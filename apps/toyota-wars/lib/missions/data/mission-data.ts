import { MissionBaseSchema, type MissionInput } from "@toyota/missions";

import cutTheHeadData from "@/data/missions/03-cut-the-head.json";
import firstContactData from "@/data/missions/01-first-contact.json";
import holdTheLineData from "@/data/missions/02-hold-the-line.json";
import secureTheCrossroadsData from "@/data/missions/04-secure-the-crossroads.json";
import stopTheConvoyData from "@/data/missions/06-stop-the-convoy.json";
import tutorialData from "@/data/missions/00-tutorial.json";
import vipEscortData from "@/data/missions/05-vip-escort.json";

const missionData = {
  tutorial: tutorialData,
  "first-contact": firstContactData,
  "hold-the-line": holdTheLineData,
  "cut-the-head": cutTheHeadData,
  "secure-the-crossroads": secureTheCrossroadsData,
  "vip-escort": vipEscortData,
  "stop-the-convoy": stopTheConvoyData,
} as const;

export type MissionDataId = keyof typeof missionData;

export function loadMissionData(id: MissionDataId): MissionInput {
  return MissionBaseSchema.parse(missionData[id]);
}
