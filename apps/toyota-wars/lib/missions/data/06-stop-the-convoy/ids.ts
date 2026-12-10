// apps/toyota-wars/lib/missions/data/06-stop-the-convoy/ids.ts
export const STOP_THE_CONVOY_MISSION_ID = "stop-the-convoy";

export const CONVOY_SQUAD_IDS = {
  convoy: "convoy",
  convoyScreen: "convoy-screen",
  interceptors: "interceptors",
} as const;

export const CONVOY_OBJECTIVE_IDS = {
  destroyConvoy: "destroy-convoy",
  convoyMustNotArrive: "convoy-must-not-arrive",
} as const;
