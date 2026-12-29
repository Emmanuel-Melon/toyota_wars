// packages/ai/src/director/ai-aim.ts
import type { PlayerEngagementRole } from "./player-engagement";

export type AiSpreadConfig = {
  /** Base AI angular spread (radians) at close range for a primary shooter. */
  baseSpreadRad: number;
  /** Distance (m) where distance dispersion begins scaling upward. */
  closeRange: number;
  /** Distance (m) where distance dispersion reaches its long-range multiplier. */
  longRange: number;
  /** Maximum distance multiplier at/beyond longRange. */
  maxDistanceMultiplier: number;
  /** Spread added per m/s of the firing vehicle's own speed. */
  attackerSpeedPenalty: number;
  /** Spread added per m/s of the target's lateral (evasive) speed. */
  targetLateralSpeedPenalty: number;
  /** Initial multiplier when an enemy first acquires a target (walks down to 1). */
  walkInStartMultiplier: number;
  /** Seconds of continuous exposure before walk-in reaches 1.0x. */
  walkInDurationSec: number;
  /** Extra spread multiplier when the shooter is outside the player's camera view. */
  offScreenMultiplier: number;
  /** Health fraction below which the player receives mild mercy dispersion. */
  lowHealthThreshold: number;
  /** Spread multiplier when player health is below lowHealthThreshold. */
  lowHealthMultiplier: number;
  /** Maximum total spread clamp (radians). */
  maxSpreadRad: number;
  roleMultipliers: Record<PlayerEngagementRole, number>;
  /** Multiplier for AI-vs-AI shots (neither targeting the player). */
  aiVsAiMultiplier: number;
};

export const DEFAULT_AI_SPREAD_CONFIG: AiSpreadConfig = {
  baseSpreadRad: 0.013,
  closeRange: 55,
  longRange: 340,
  maxDistanceMultiplier: 4.2,
  attackerSpeedPenalty: 0.0022,
  targetLateralSpeedPenalty: 0.0028,
  walkInStartMultiplier: 2.6,
  walkInDurationSec: 2.8,
  offScreenMultiplier: 1.75,
  lowHealthThreshold: 0.25,
  lowHealthMultiplier: 1.35,
  maxSpreadRad: 0.22,
  roleMultipliers: {
    primary: 1.0,
    secondary: 1.55,
    suppressor: 2.35,
  },
  aiVsAiMultiplier: 1.15,
};

export type AiSpreadInput = {
  distance: number;
  weaponBaseSpread: number;
  bloomSpread: number;
  attackerSpeed: number;
  targetLateralSpeed: number;
  targetingPlayer: boolean;
  role: PlayerEngagementRole | null;
  exposureSeconds: number;
  isOffScreen: boolean;
  targetHealthFraction: number;
  retreating: boolean;
  retreatSpreadMultiplier: number;
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * Computes realistic AI angular spread (radians) that widens with distance,
 * target lateral evasion, attacker movement, engagement role, walk-in time,
 * off-screen position, and low-HP grace.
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
    ? config.roleMultipliers[input.role ?? "suppressor"]
    : config.aiVsAiMultiplier;

  const walkInT = clamp01(
    input.exposureSeconds / Math.max(0.01, config.walkInDurationSec),
  );
  const walkInMultiplier =
    config.walkInStartMultiplier +
    (1 - config.walkInStartMultiplier) * walkInT;

  const offScreenMultiplier =
    input.targetingPlayer && input.isOffScreen ? config.offScreenMultiplier : 1;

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
      return 0.55;
    case "secondary":
      return 0.85;
    case "suppressor":
    case null:
      return 1.15;
  }
}

export type AiBurstProfile = {
  reactionMinSec: number;
  reactionMaxSec: number;
  burstMinShots: number;
  burstMaxShots: number;
  pauseMinSec: number;
  pauseMaxSec: number;
  /** Seconds without LOS before acquisition delay & exposure lock reset. */
  losResetSec: number;
};

export const AI_BURST_PROFILES: Record<string, AiBurstProfile> = {
  dshk: {
    reactionMinSec: 0.65,
    reactionMaxSec: 1.05,
    burstMinShots: 5,
    burstMaxShots: 8,
    pauseMinSec: 1.5,
    pauseMaxSec: 2.4,
    losResetSec: 1.6,
  },
  zu23: {
    reactionMinSec: 0.8,
    reactionMaxSec: 1.25,
    burstMinShots: 4,
    burstMaxShots: 6,
    pauseMinSec: 2.0,
    pauseMaxSec: 3.1,
    losResetSec: 1.6,
  },
  type63: {
    reactionMinSec: 1.1,
    reactionMaxSec: 1.6,
    burstMinShots: 1,
    burstMaxShots: 2,
    pauseMinSec: 3.5,
    pauseMaxSec: 5.0,
    losResetSec: 2.0,
  },
};

export const DEFAULT_AI_BURST_PROFILE: AiBurstProfile = AI_BURST_PROFILES.dshk;

export function getAiBurstProfile(weaponId: string): AiBurstProfile {
  return AI_BURST_PROFILES[weaponId] ?? DEFAULT_AI_BURST_PROFILE;
}

export type AiFireCadencePhase = "idle" | "acquiring" | "bursting" | "pausing";

export type AiFireCadenceState = {
  phase: AiFireCadencePhase;
  timer: number;
  shotsRemaining: number;
  exposureSeconds: number;
  lostSightSeconds: number;
  targetId: string | null;
  seed: number;
};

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
    exposureSeconds: 0,
    lostSightSeconds: 0,
    targetId: null,
    seed: hashSeed(unitId),
  };
}

/**
 * Advances target acquisition, burst/pause rhythm, and exposure walk-in.
 * Returns true when the AI is currently allowed to pull the trigger.
 */
export function stepAiFireCadence(
  state: AiFireCadenceState,
  profile: AiBurstProfile,
  delta: number,
  hasTargetAndLos: boolean,
  targetId: string | null,
  evasiveBreak = false,
): boolean {
  const dt = Math.max(0, delta);

  if (targetId !== state.targetId) {
    state.targetId = targetId;
    state.phase = "idle";
    state.timer = 0;
    state.shotsRemaining = 0;
    state.exposureSeconds = 0;
    state.lostSightSeconds = 0;
  }

  if (!hasTargetAndLos) {
    state.lostSightSeconds += dt;
    // Breaking cover decays walk-in lock quickly and resets acquisition after grace.
    state.exposureSeconds = Math.max(0, state.exposureSeconds - dt * 1.6);
    if (state.lostSightSeconds >= profile.losResetSec) {
      state.phase = "idle";
      state.timer = 0;
      state.shotsRemaining = 0;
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
      state.phase = "bursting";
      state.shotsRemaining = Math.max(
        1,
        rangeInt(state, profile.burstMinShots, profile.burstMaxShots),
      );
      return true;
    }
    return false;
  }

  return state.shotsRemaining > 0;
}

/**
 * Call once per fired shot; transitions into a cooling/re-aim pause when the
 * current burst completes.
 */
export function recordAiBurstShot(
  state: AiFireCadenceState,
  profile: AiBurstProfile,
  extraPauseScale = 1,
): void {
  if (state.phase !== "bursting") return;
  state.shotsRemaining -= 1;
  if (state.shotsRemaining <= 0) {
    state.phase = "pausing";
    state.timer =
      rangeValue(state, profile.pauseMinSec, profile.pauseMaxSec) *
      Math.max(0.5, extraPauseScale);
  }
}
