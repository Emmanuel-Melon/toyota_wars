// apps/toyota-wars/feature/map/missionindex.ts
import type { MissionLocation } from "./types";

export interface MissionHere {
  mission: MissionLocation;
  /** 1-based position in the missions array, shown on the pin */
  n: number;
}

export type MissionIndex = Map<string, MissionHere[]>;

export function indexMissionsByLocation(
  missions: MissionLocation[],
): MissionIndex {
  const index: MissionIndex = new Map();
  missions.forEach((mission, i) => {
    const list = index.get(mission.locationId) ?? [];
    list.push({ mission, n: i + 1 });
    index.set(mission.locationId, list);
  });
  return index;
}
