// apps/toyota-wars/feature/map/types.ts
export type FactionAlignment = "ally" | "hostile" | "neutral";

export interface Faction {
  id: string;
  name: string;
  shortName: string;
  alignment: FactionAlignment;
  color: string; // "#RRGGBB"
}

export type LocationCategory =
  | "region"
  | "naturalFeature"
  | "settlement"
  | "installation";

export interface MapLocation {
  id: string;
  name: string;
  category: LocationCategory;
  parentId: string | null;
  controllingFactionId: string | null;
  /** secure | fortified | contested | besieged | occupied | active | hostile | ... */
  status: string;
  mapCoords: { x: number; y: number }; // 0..1000 grid
  summary: string;
  coordinatesLabel?: string;
  terrainProfile?: string;
}

export interface MissionLocation {
  missionId: string;
  missionName: string;
  locationId: string;
  destinationLocationId?: string;
}

/**
 * What the PLAYER knows, as opposed to what is true.
 *  unknown   - not drawn at all, fog stays on
 *  rumored   - grey "?" marker, no name, small clearing in the fog
 *  known     - name and position shown, controller not shown
 *  confirmed - controller colour, status and control zone shown
 */
export type Knowledge = "unknown" | "rumored" | "known" | "confirmed";

/** Campaign-driven change to the base data. Applied in array order. */
export interface ControlOverride {
  afterMission: string;
  locationId: string;
  controllingFactionId: string | null;
  status?: string;
}