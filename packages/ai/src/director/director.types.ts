// ============================================================================
// Attack Token Pool & Player Engagement
// Types for the global attack-token pool, candidate evaluation, and live
// unit status used to coordinate how many enemies engage the player at once.
// ============================================================================

export type AttackTokenType = "primary" | "flank" | "suppression";

/** Backwards-compatible alias for the unit's held attack token type. */
export type PlayerEngagementRole = AttackTokenType;

export type TokenReturnReason =
  | "dead"
  | "reloading"
  | "lostLos"
  | "disabled"
  | "disengaged";

export type AttackTokenPoolConfig = {
  /** High-accuracy lethal threat slot(s), preceded by an audio/visual telegraph. */
  primary: number;
  /** Flanking / support pressure slot(s) with moderate accuracy. */
  flank: number;
  /** Loud, high-visibility tracer suppression slot(s) aiming wide / leading ahead. */
  suppression: number;
};

export type PlayerEngagementDirectorConfig = {
  pool: AttackTokenPoolConfig;
  /** Minimum ms an existing valid holder retains stickiness bonus. */
  minHoldMs: number;
  /** Grace ms a flanking holder keeps its token while maneuvering around cover. */
  flankLosGraceMs: number;
  /** Brief grace ms a suppression holder keeps its token during momentary occlusion. */
  suppressionLosGraceMs: number;
  /** Cooldown ms after a Primary holder returns its token before it competes evenly to reclaim Primary. */
  primaryReturnCooldownMs: number;
  /** Extra score bonus for existing holders to avoid frame-to-frame thrashing. */
  stickinessBonus: number;
  /** Aggro score weight relative to proximity. */
  aggroWeight: number;
  /** Distance normalization reference (meters). */
  referenceDistance: number;
};

export type PlayerEngagementCandidate = {
  id: string;
  distance: number;
  aggro: number;
  /** Normalized health ratio (0..1); <= 0 is treated as dead. */
  health: number;
  hasLineOfSight: boolean;
  /** True while the unit is between bursts / reloading and cannot hold Primary. */
  isReloading?: boolean;
  /** True when the unit's weapon is destroyed/disabled. */
  weaponDisabled?: boolean;
  /** Bearing (radians, atan2(dx, dz)) from the player to this candidate, used to pick flankers at an angle. */
  angleFromPlayer?: number;
};

export type AttackTokenGrant = {
  unitId: string;
  type: AttackTokenType;
  grantedAt: number;
  lastSeenAt: number;
  /** Increments on each new grant or promotion so consumers can detect fresh claims. */
  sequence: number;
};

export type AttackTokenPoolSnapshot = {
  capacity: AttackTokenPoolConfig;
  held: AttackTokenPoolConfig;
  available: AttackTokenPoolConfig;
  primaryHolderId: string | null;
};

export type UnitLiveStatus = {
  reloading: boolean;
  weaponDisabled: boolean;
  hasLineOfSight: boolean;
};

export type ScoredCandidate = {
  candidate: PlayerEngagementCandidate;
  score: number;
};

// ============================================================================
// Player Focus & Engagement Quota
// Parameters and inputs for dynamically scaling how many enemy vehicles are
// allowed to focus on the player based on battlefield force balance.
// ============================================================================

export type PlayerFocusConfig = {
  fraction: number;
  minTargets: number;
  maxTargets: number;
  minAllyAvailability: number;
  maxAllyAvailability: number;
  minEnemyPressure: number;
  maxEnemyPressure: number;
};

export type PlayerFocusInput = {
  enemyVehicles: number;
  allyVehicles: number;
  allyStrength: number;
  enemyStrength: number;
  config: PlayerFocusConfig;
};

// ============================================================================
// AI Aim, Spread & Suppression Offsets
// Configuration and per-shot inputs for computing angular dispersion and
// deliberate world-space suppression aim offsets.
// ============================================================================

export type AiSpreadConfig = {
  /** Base AI angular spread (radians) at close range for a standard shooter. */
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
  /** Seconds after first becoming visible to the player during which opening bursts stay wide. */
  firstShotGraceSec: number;
  /** Spread multiplier applied during the firstShotGraceSec window. */
  firstShotGraceMultiplier: number;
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

export type AiSpreadInput = {
  distance: number;
  weaponBaseSpread: number;
  bloomSpread: number;
  attackerSpeed: number;
  targetLateralSpeed: number;
  targetingPlayer: boolean;
  role: PlayerEngagementRole | null;
  exposureSeconds: number;
  /** Seconds this vehicle has been visible in the player's camera frustum + LOS. */
  timeVisibleToPlayer?: number;
  isOffScreen: boolean;
  targetHealthFraction: number;
  retreating: boolean;
  retreatSpreadMultiplier: number;
};

export type SuppressionAimInput = {
  shooterX: number;
  shooterZ: number;
  targetX: number;
  targetZ: number;
  targetVelX: number;
  targetVelZ: number;
  distance: number;
  burstShotIndex: number;
  /** Deterministic per-unit side preference (-1 or +1). */
  sideSign: number;
};

export type SuppressionAimOffset = {
  offsetX: number;
  offsetY: number;
  offsetZ: number;
};

// ============================================================================
// AI Fire Cadence & Burst Profiles
// State machine types and weapon-specific timing profiles governing reaction
// delay, Primary telegraph windups, burst lengths, and reload pauses.
// ============================================================================

export type AiBurstProfile = {
  reactionMinSec: number;
  reactionMaxSec: number;
  /** Audio/visual telegraph windup before a Primary attacker's accurate burst. */
  telegraphSec: number;
  burstMinShots: number;
  burstMaxShots: number;
  pauseMinSec: number;
  pauseMaxSec: number;
  /** Seconds without LOS before acquisition delay & exposure lock reset. */
  losResetSec: number;
};

export type AiFireCadencePhase =
  | "idle"
  | "acquiring"
  | "telegraphing"
  | "bursting"
  | "pausing";

export type AiFireCadenceState = {
  phase: AiFireCadencePhase;
  timer: number;
  shotsRemaining: number;
  burstShotsFired: number;
  exposureSeconds: number;
  lostSightSeconds: number;
  targetId: string | null;
  seed: number;
  /** True on the frame the unit enters `"telegraphing"`; cleared on subsequent steps. */
  telegraphJustStarted: boolean;
  /** True on the frame a burst completes and enters reload `"pausing"`. */
  burstJustEnded: boolean;
};