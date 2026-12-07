export const SQUAD_DIRECTIVE = {
  ADVANCE: "advance",
  HOLD: "hold",
  FLANK: "flank",
  FIGHTING_RETREAT: "fightingRetreat",
  GENERAL_RETREAT: "generalRetreat",
} as const;

export type SquadDirective =
  (typeof SQUAD_DIRECTIVE)[keyof typeof SQUAD_DIRECTIVE];

export const FIRETEAM_TACTIC = {
  HOLD_FORMATION: "holdFormation",
  SUPPRESS_ANVIL: "suppressAnvil",
  FLANK_HOOK: "flankHook",
  COUNTER_AMBUSH: "counterAmbush",
  BOUNDING_RETREAT: "boundingRetreat",
  PRESS: "press",
  SPLIT_FIRE: "splitFire",
} as const;

export type FireteamTactic =
  (typeof FIRETEAM_TACTIC)[keyof typeof FIRETEAM_TACTIC];

export const MEMBER_INTENT = {
  SUPPRESS: "suppress",
  ADVANCE: "advance",
  FLANK: "flank",
  REGROUP: "regroup",
} as const;

export type MemberIntent = (typeof MEMBER_INTENT)[keyof typeof MEMBER_INTENT];

export interface FireteamMember {
  id: string;
  position: { x: number; y: number };
  health: number; // 0 to 1
  isRetreating: boolean;
  canManeuver?: boolean;
  fireRange?: number;
  maneuverAptitude?: number;
  vehicle?: unknown;
  weapon?: unknown;
}

export interface MemberAssignment {
  memberId: string;
  intent: MemberIntent;
  anchor?: { x: number; y: number } | null;
  assignedAt: number;
  minCommitmentMs: number;
}

export interface FireteamContext {
  fireteamId: string;
  macroDirective: SquadDirective;
  members: FireteamMember[];
  avgHealth: number;
  /** Number of enemy units within local engagement / pursuit radius */
  localEnemiesCount: number;
  /** Number of allied units in this fireteam */
  localAlliesCount: number;
  /** Distance to the closest pursuing enemy */
  closestEnemyDistance: number;
  effectiveStrengthRatio?: number;
  now?: number;
  referencePoint?: { x: number; y: number } | null;
  enemies?: ReadonlyArray<{ x: number; y: number }>;
  splitAllowed?: boolean;
  previousAssignments?: ReadonlyArray<MemberAssignment>;
  previousTactic?: FireteamTactic;
}

export interface TacticalAdaptationResult {
  adaptedDirective: SquadDirective;
  fireteamTactic: FireteamTactic;
  assignments?: MemberAssignment[];
}
