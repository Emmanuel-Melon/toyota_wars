// apps/toyota-wars/lib/missions/data/05-vip-escort/ids.ts
export const VIP_ESCORT_MISSION_ID = "vip-escort";

export const VIP_ESCORT_SQUAD_IDS = {
  vip: "vip",
  escort: "escort",
  northAmbush: "north-ambush",
  extractionBlockade: "extraction-blockade",
} as const;

export const VIP_ESCORT_OBJECTIVE_IDS = {
  vipArrives: "vip-arrives",
  keepVipAlive: "keep-vip-alive",
} as const;
