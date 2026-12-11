// data/missions/04-secure-the-crossroads/mission.ts
// Composes the split mission JSONs into one MissionInput for mission-data.ts.
import arenaData from "./arena.json";
import missionCore from "./mission.json";
import objectivesData from "./objectives.json";
import squadsData from "./squads.json";

// `zones` is a mission-level field in MissionBaseSchema, not part of ArenaSchema.
const { zones, schemaVersion: _arenaSchemaVersion, ...arena } = arenaData;

export const secureTheCrossroadsMission = {
  ...missionCore,
  zones: zones ?? [],
  arena,
  squads: squadsData.squads,
  objectives: objectivesData.objectives,
  failConditions: objectivesData.failConditions,
};
