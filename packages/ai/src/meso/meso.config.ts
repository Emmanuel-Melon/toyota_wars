// apps/toyota-wars/lib/meso/meso.config.ts
export const MESO_CONFIG = {
  /** Local radius (in meters) to check for nearby enemies and allies during pursuit/retreat */
  localAwarenessRadius: 2000,
  /**
   * If local allies / local enemies >= this ratio during a retreat,
   * the force has sufficient numerical superiority to counter-ambush.
   * E.g., 7 allies vs 4 enemies = 1.75 ratio (exceeds 1.2 threshold).
   */
  counterAmbushSuperiorityRatio: 1.2,
  /** Minimum health percentage required to initiate a counter-ambush */
  minHealthForCounterAttack: 0.35,
  pressSuperiorityRatio: 1.5,
  pressEffectiveStrengthRatio: 1.3,
  pressMaxLocalEnemies: 4,
  splitMinCommitmentMs: 1200,
  splitHysteresisMargin: 0.12,
  splitCriticalHealth: 0.3,
  splitMaxManeuverFraction: 0.34,
  splitGapRangeFactor: 0.55,
  splitGapMinMeters: 45,
  splitGapMaxMeters: 110,
} as const;
