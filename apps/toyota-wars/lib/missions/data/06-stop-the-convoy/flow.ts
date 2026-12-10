// apps/toyota-wars/lib/missions/data/06-stop-the-convoy/flow.ts
import { loadMissionData } from "../mission-data";
import type { GameMissionBundle } from "../../missions.registry";

export const stopTheConvoy = loadMissionData("stop-the-convoy");

// No flow steps yet — add cutscenes.ts/qtes.ts and the step registry,
// mission sequence, and FlowScript exports here when the mission gets
// cinematic content (same shape as first-contact/flow.ts).
export const stopTheConvoyBundle: GameMissionBundle = {
  mission: stopTheConvoy,
};
