import type {
  AiBurstProfile,
  AiSpreadConfig,
  AttackTokenPoolConfig,
  PlayerEngagementDirectorConfig,
} from "./director.types";

// ============================================================================
// Attack Token Pool & Player Engagement
// Default slot capacities, grace/cooldown timers, and candidate scoring
// weights for PlayerEngagementDirector.
// ============================================================================

export const DEFAULT_ATTACK_TOKEN_POOL: AttackTokenPoolConfig = {
  primary: 1,
  flank: 1,
  suppression: 2,
};

export const DEFAULT_PLAYER_ENGAGEMENT_CONFIG: PlayerEngagementDirectorConfig =
  {
    pool: DEFAULT_ATTACK_TOKEN_POOL,
    minHoldMs: 2600,
    flankLosGraceMs: 1500,
    suppressionLosGraceMs: 500,
    primaryReturnCooldownMs: 900,
    stickinessBonus: 0.35,
    aggroWeight: 0.02,
    referenceDistance: 280,
  };

/** Internal scoring weights used during candidate selection. */
export const ENGAGEMENT_SCORING = {
  maxAggroScore: 2,
  losBonus: 0.45,
  healthWeight: 0.15,
  minHoldMultiplier: 2,
  promotionStickinessMultiplier: 0.4,
  flankAngleWeight: 0.65,
  suppressionIdealDistance: 135,
  suppressionMaxBonus: 0.35,
  suppressionFalloffDistance: 260,
} as const;

// ============================================================================
// AI Aim, Spread & Velocity Tracking
// Default dispersion parameters, target-velocity smoothing constants, and
// low-level tuning knobs for spread curves and suppression offsets.
// ============================================================================

export const DEFAULT_AI_SPREAD_CONFIG: AiSpreadConfig = {
  baseSpreadRad: 0.013,
  closeRange: 55,
  longRange: 340,
  maxDistanceMultiplier: 4.2,
  attackerSpeedPenalty: 0.0022,
  targetLateralSpeedPenalty: 0.0028,
  walkInStartMultiplier: 2.5,
  walkInDurationSec: 2.6,
  offScreenMultiplier: 1.75,
  firstShotGraceSec: 0.75,
  firstShotGraceMultiplier: 2.6,
  lowHealthThreshold: 0.25,
  lowHealthMultiplier: 1.35,
  maxSpreadRad: 0.22,
  roleMultipliers: {
    primary: 0.78,
    flank: 1.45,
    suppression: 2.15,
  },
  aiVsAiMultiplier: 1.15,
};

/** Exponential smoothing time constants (seconds) for target velocity estimation. */
export const VELOCITY_TRACKING_TAU = {
  aiVsAi: 0.5,
  primary: 0.45,
  flank: 0.8,
  suppression: 1.15,
} as const;

/** Tuning constants for spread curve, suppression offsets, and cadence decay. */
export const AI_AIM_TUNING = {
  distanceCurveExponent: 1.35,
  minSpreadRad: 0.002,
  suppressionMovingSpeedThreshold: 2.5,
  suppressionLeadScale: 1.15,
  suppressionLeadMinMeters: 6.5,
  suppressionLeadMaxMeters: 16,
  suppressionWideDistanceFactor: 0.042,
  suppressionWideMinMeters: 4.0,
  suppressionWideMaxMeters: 8.5,
  lostSightExposureDecayRate: 1.6,
  evasiveExposureDecayRate: 2.0,
  suppressionBurstMultiplier: 1.5,
  suppressionBurstMinBonusShots: 2,
  minExtraPauseScale: 0.5,
} as const;

// ============================================================================
// AI Fire Cadence & Burst Profiles
// Per-weapon reaction, telegraph, burst, and reload-pause timing presets.
// ============================================================================

export const AI_BURST_PROFILES: Record<string, AiBurstProfile> = {
  dshk: {
    reactionMinSec: 0.55,
    reactionMaxSec: 0.95,
    telegraphSec: 0.55,
    burstMinShots: 5,
    burstMaxShots: 8,
    pauseMinSec: 1.6,
    pauseMaxSec: 2.5,
    losResetSec: 1.6,
  },
  zu23: {
    reactionMinSec: 0.7,
    reactionMaxSec: 1.15,
    telegraphSec: 0.6,
    burstMinShots: 4,
    burstMaxShots: 6,
    pauseMinSec: 2.1,
    pauseMaxSec: 3.1,
    losResetSec: 1.6,
  },
  type63: {
    reactionMinSec: 0.95,
    reactionMaxSec: 1.45,
    telegraphSec: 0.75,
    burstMinShots: 3,
    burstMaxShots: 5,
    pauseMinSec: 4.5,
    pauseMaxSec: 6.5,
    losResetSec: 2.0,
  },
};

export const DEFAULT_AI_BURST_PROFILE: AiBurstProfile = AI_BURST_PROFILES.dshk;