// apps/toyota-wars/lib/missions/data/cut-the-head/ids.ts
export const CUT_THE_HEAD_MISSION_ID = "cut-the-head";

export const CUT_THE_HEAD_SQUAD_IDS = {
  support: "support",
  warband: "warband",
  reinforcements: "reinforcements",
} as const;

export const CUT_THE_HEAD_OBJECTIVE_IDS = {
  killLeader: "kill-leader",
  supportAlive: "support-alive",
  killWarband: "kill-warband",
} as const;
