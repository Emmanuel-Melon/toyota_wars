// apps/toyota-wars/lib/missions/data/secure-the-crossroads/flow.ts
import { loadMissionData } from "../mission-data";
import type { GameMissionBundle } from "../../missions.registry";

export const secureTheCrossroads = loadMissionData("secure-the-crossroads");

// No flow steps yet — add cutscenes.ts/qtes.ts and the step registry,
// mission sequence, and FlowScript exports here when the mission gets
// cinematic content (same shape as first-contact/flow.ts).
export const secureTheCrossroadsBundle: GameMissionBundle = {
  mission: secureTheCrossroads,
};
