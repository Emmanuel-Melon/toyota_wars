import { MissionBaseSchema, type MissionInput } from "@toyota/missions";

import { cutTheHeadMission as cutTheHeadData } from "@/data/missions/03-cut-the-head/mission";
import { firstContactMission as firstContactData } from "@/data/missions/01-first-contact/mission";
import { holdTheLineMission as holdTheLineData } from "@/data/missions/02-hold-the-line/mission";
import { secureTheCrossroadsMission as secureTheCrossroadsData } from "@/data/missions/04-secure-the-crossroads/mission";
import { stopTheConvoyMission as stopTheConvoyData } from "@/data/missions/06-stop-the-convoy/mission";
import { tutorialMission as tutorialData } from "@/data/missions/00-tutorial/mission";
import { vipEscortMission as vipEscortData } from "@/data/missions/05-vip-escort/mission";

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
