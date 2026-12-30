// packages/ai/src/director/ai-aim.ts
import {
  AI_BURST_PROFILES,
  DEFAULT_AI_BURST_PROFILE,
  DEFAULT_AI_SPREAD_CONFIG,
} from "./director.config";
import type {
  AiBurstProfile,
  AiFireCadenceState,
  AiSpreadConfig,
  AiSpreadInput,
  PlayerEngagementRole,
  SuppressionAimInput,
  SuppressionAimOffset,
} from "./director.types";


function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Computes realistic AI angular spread (radians) differentiated by attack token
 * role, distance, lateral evasion, attacker movement, walk-in time, off-screen
 * position, and low-HP grace.
 */
export function computeAiShotSpread(
  input: AiSpreadInput,
  config: AiSpreadConfig = DEFAULT_AI_SPREAD_CONFIG,
): number {
  const distRange = Math.max(1, config.longRange - config.closeRange);
  const distT = clamp01((input.distance - config.closeRange) / distRange);
  // Gently convex curve: stays dangerous up close, degrades noticeably at long range.
  const distanceMultiplier =
    1 + (config.maxDistanceMultiplier - 1) * Math.pow(distT, 1.35);

  const roleMultiplier = input.targetingPlayer
    ? config.roleMultipliers[input.role ?? "suppression"]
    : config.aiVsAiMultiplier;

  const walkInT = clamp01(
    input.exposureSeconds / Math.max(0.01, config.walkInDurationSec),
  );
  const walkInMultiplier =
    config.walkInStartMultiplier +
    (1 - config.walkInStartMultiplier) * walkInT;

  const offScreenMultiplier =
    input.targetingPlayer && input.isOffScreen ? config.offScreenMultiplier : 1;

  const firstShotGraceMultiplier =
    input.targetingPlayer &&
    input.timeVisibleToPlayer !== undefined &&
    input.timeVisibleToPlayer < config.firstShotGraceSec
      ? config.firstShotGraceMultiplier
      : 1;

  const lowHealthMultiplier =
    input.targetingPlayer &&
    input.targetHealthFraction > 0 &&
    input.targetHealthFraction <= config.lowHealthThreshold
      ? config.lowHealthMultiplier
      : 1;

  const base = Math.max(config.baseSpreadRad, input.weaponBaseSpread);
  const coreSpread =
    base *
    distanceMultiplier *
    roleMultiplier *
    walkInMultiplier *
    offScreenMultiplier *
    firstShotGraceMultiplier *
    lowHealthMultiplier;

  const motionPenalty =
    Math.abs(input.attackerSpeed) * config.attackerSpeedPenalty +
    Math.abs(input.targetLateralSpeed) * config.targetLateralSpeedPenalty;

  const combined =
    (coreSpread + motionPenalty + Math.max(0, input.bloomSpread)) *
    (input.retreating ? input.retreatSpreadMultiplier : 1);

  return Math.min(config.maxSpreadRad, Math.max(0.002, combined));
}

/**
 * Computes a deliberate world-space aim offset for Suppression token holders:
 * - When the player is moving, leads ahead of their travel path and sweeps
 *   tracers across their lane to force evasive driving.
 * - When stationary/slow, aims deliberately wide to either side so rounds
 *   whizz past and kick up dust without unfair unavoidable chip damage.
 */
export function computeSuppressionAimOffset(
  input: SuppressionAimInput,
  out: SuppressionAimOffset = { offsetX: 0, offsetY: 0, offsetZ: 0 },
): SuppressionAimOffset {
  const speed = Math.hypot(input.targetVelX, input.targetVelZ);
  const sign = input.sideSign < 0 ? -1 : 1;
  const shot = input.burstShotIndex;

  if (speed > 2.5) {
    // Lead ahead of the player's current travel path + sweep across their lane.
    const velDirX = input.targetVelX / speed;
    const velDirZ = input.targetVelZ / speed;
    const perpX = -velDirZ;
    const perpZ = velDirX;
    const leadMeters = clamp(speed * 1.15, 6.5, 16);
    const laneSweep = Math.sin(shot * 1.15 + sign * 0.8) * 2.8;

    out.offsetX = velDirX * leadMeters + perpX * laneSweep;
    out.offsetZ = velDirZ * leadMeters + perpZ * laneSweep;
    out.offsetY = shot % 3 === 0 ? 0.35 : -0.15;
    return out;
  }

  // Stationary / slow player: deliberately aim slightly wide left/right.
  const dx = input.targetX - input.shooterX;
  const dz = input.targetZ - input.shooterZ;
  const len = Math.hypot(dx, dz) || 1;
  const dirX = dx / len;
  const dirZ = dz / len;
  const lateralX = -dirZ;
  const lateralZ = dirX;

  const baseWide = clamp(input.distance * 0.042, 4.0, 8.5);
  const side = sign * (shot % 6 < 3 ? 1 : -1);
  const lateral = side * baseWide * (1 + 0.22 * Math.sin(shot * 1.3));
  const depth = Math.cos(shot * 0.9) * 2.2;

  out.offsetX = lateralX * lateral + dirX * depth;
  out.offsetZ = lateralZ * lateral + dirZ * depth;
  out.offsetY = 0.2;
  return out;
}

/**
 * Exponential smoothing time constant (seconds) for an AI gunner's estimate
 * of target velocity. Higher values make sudden player turns/braking break
 * enemy lead prediction more effectively.
 */
export function velocityTrackingTauForRole(
  targetingPlayer: boolean,
  role: PlayerEngagementRole | null,
): number {
  if (!targetingPlayer) return 0.5;
  switch (role) {
    case "primary":
      return 0.45;
    case "flank":
      return 0.8;
    case "suppression":
    case null:
      return 1.15;
  }
}

export function getAiBurstProfile(weaponId: string): AiBurstProfile {
  return AI_BURST_PROFILES[weaponId] ?? DEFAULT_AI_BURST_PROFILE;
}

function nextUnitRandom(state: AiFireCadenceState): number {
  state.seed = (state.seed * 1664525 + 1013904223) >>> 0;
  return state.seed / 0x100000000;
}

function rangeValue(
  state: AiFireCadenceState,
  min: number,
  max: number,
): number {
  return min + (max - min) * nextUnitRandom(state);
}

function rangeInt(state: AiFireCadenceState, min: number, max: number): number {
  return Math.round(rangeValue(state, min, max));
}

export function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0 || 1;
}

export function createAiFireCadenceState(unitId: string): AiFireCadenceState {
  return {
    phase: "idle",
    timer: 0,
    shotsRemaining: 0,
    burstShotsFired: 0,
    exposureSeconds: 0,
    lostSightSeconds: 0,
    targetId: null,
    seed: hashSeed(unitId),
    telegraphJustStarted: false,
    burstJustEnded: false,
  };
}

function startBurst(
  state: AiFireCadenceState,
  profile: AiBurstProfile,
  role: PlayerEngagementRole | null,
): void {
  state.phase = "bursting";
  state.burstShotsFired = 0;
  const baseShots = Math.max(
    1,
    rangeInt(state, profile.burstMinShots, profile.burstMaxShots),
  );
  // Suppression gunners fire longer, louder bursts to pin and pressure the player.
  state.shotsRemaining =
    role === "suppression"
      ? Math.max(baseShots + 2, Math.round(baseShots * 1.5))
      : baseShots;
}

/**
 * Advances target acquisition, Primary telegraph windup, burst/pause rhythm,
 * and exposure walk-in. Returns true when the AI is allowed to fire.
 */
export function stepAiFireCadence(
  state: AiFireCadenceState,
  profile: AiBurstProfile,
  delta: number,
  hasTargetAndLos: boolean,
  targetId: string | null,
  evasiveBreak = false,
  role: PlayerEngagementRole | null = null,
): boolean {
  const dt = Math.max(0, delta);
  state.telegraphJustStarted = false;
  state.burstJustEnded = false;

  if (targetId !== state.targetId) {
    state.targetId = targetId;
    state.phase = "idle";
    state.timer = 0;
    state.shotsRemaining = 0;
    state.burstShotsFired = 0;
    state.exposureSeconds = 0;
    state.lostSightSeconds = 0;
  }

  if (!hasTargetAndLos) {
    state.lostSightSeconds += dt;
    // Breaking cover cancels any pending Primary telegraph immediately and decays walk-in.
    if (state.phase === "telegraphing") {
      state.phase = "idle";
      state.timer = 0;
    } else if (state.phase === "pausing") {
      // Finish reload / burst-cooldown timer even while holding no attack token or behind cover.
      state.timer -= dt;
      if (state.timer <= 0) {
        state.phase = "idle";
        state.timer = 0;
      }
    }
    state.exposureSeconds = Math.max(0, state.exposureSeconds - dt * 1.6);
    if (state.lostSightSeconds >= profile.losResetSec) {
      if (state.phase !== "pausing") {
        state.phase = "idle";
        state.timer = 0;
      }
      state.shotsRemaining = 0;
      state.burstShotsFired = 0;
      state.exposureSeconds = 0;
    }
    return false;
  }

  state.lostSightSeconds = 0;

  if (evasiveBreak) {
    // Hard evasive maneuvers push walk-in accuracy back down.
    state.exposureSeconds = Math.max(0, state.exposureSeconds - dt * 2.0);
  } else {
    state.exposureSeconds += dt;
  }

  if (state.phase === "idle") {
    state.phase = "acquiring";
    state.timer = rangeValue(
      state,
      profile.reactionMinSec,
      profile.reactionMaxSec,
    );
    return false;
  }

  if (state.phase === "acquiring" || state.phase === "pausing") {
    state.timer -= dt;
    if (state.timer <= 0) {
      if (role === "primary" && profile.telegraphSec > 0) {
        state.phase = "telegraphing";
        state.timer = profile.telegraphSec;
        state.telegraphJustStarted = true;
        return false;
      }
      startBurst(state, profile, role);
      return true;
    }
    return false;
  }

  if (state.phase === "telegraphing") {
    // If the unit lost its Primary token during windup, cancel the telegraph cleanly.
    if (role !== "primary") {
      state.phase = "acquiring";
      state.timer = profile.reactionMinSec * 0.5;
      return false;
    }
    state.timer -= dt;
    if (state.timer <= 0) {
      startBurst(state, profile, role);
      return true;
    }
    return false;
  }

  return state.shotsRemaining > 0;
}

/**
 * Call once per fired shot; transitions into a cooling/reload pause when the
 * current burst completes and flags `burstJustEnded`.
 */
export function recordAiBurstShot(
  state: AiFireCadenceState,
  profile: AiBurstProfile,
  extraPauseScale = 1,
): boolean {
  if (state.phase !== "bursting") return false;
  state.shotsRemaining -= 1;
  state.burstShotsFired += 1;
  if (state.shotsRemaining <= 0) {
    state.phase = "pausing";
    state.burstJustEnded = true;
    state.timer =
      rangeValue(state, profile.pauseMinSec, profile.pauseMaxSec) *
      Math.max(0.5, extraPauseScale);
    return true;
  }
  return false;
}
