import locationsData from "@/data/world/locations.json";
import missionLocationsData from "@/data/world/mission-locations.json";

export type WorldLocation = {
  id: string;
  name: string;
  category: string;
  parentId: string | null;
  controllingFactionId: string;
  status: string;
  coordinatesLabel?: string;
  mapCoords: { x: number; y: number };
  terrainProfile: string;
  summary: string;
};

export type MissionLocationMapping = {
  missionId: string;
  missionName: string;
  locationId: string;
  locationName: string;
  destinationLocationId?: string;
  destinationLocationName?: string;
};

type LocationsFile = Record<string, WorldLocation>;
type MissionLocationsFile = { missionLocations: MissionLocationMapping[] };

const locations = locationsData as LocationsFile;
const missionLocations = (missionLocationsData as MissionLocationsFile)
  .missionLocations;

const missionLocationById = new Map(
  missionLocations.map((entry) => [entry.missionId, entry]),
);

export function getWorldLocation(id: string): WorldLocation | undefined {
  return locations[id];
}

export function getMissionLocation(
  missionId: string,
): MissionLocationMapping | undefined {
  return missionLocationById.get(missionId);
}

export function formatMissionLocationName(
  mapping: MissionLocationMapping,
): string {
  if (mapping.destinationLocationName) {
    return `${mapping.locationName} → ${mapping.destinationLocationName}`;
  }
  return mapping.locationName;
}
