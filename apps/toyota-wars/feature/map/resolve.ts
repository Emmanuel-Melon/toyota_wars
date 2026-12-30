// apps/toyota-wars/feature/map/resolve.ts
import type { ControlOverride, Faction, MapLocation } from "./types";

/**
 * Turns the static locations JSON into the state the map should show right
 * now. Overrides whose `afterMission` is in `completedMissionIds` are applied
 * in array order, so later entries win.
 */
export function resolveLocations(
  base: Record<string, MapLocation>,
  overrides: ControlOverride[] = [],
  completedMissionIds: string[] = [],
): MapLocation[] {
  const done = new Set(completedMissionIds);
  const out = new Map<string, MapLocation>(
    Object.entries(base).map(([id, loc]) => [id, { ...loc }]),
  );

  for (const o of overrides) {
    if (!done.has(o.afterMission)) continue;
    const loc = out.get(o.locationId);
    if (!loc) continue;
    loc.controllingFactionId = o.controllingFactionId;
    if (o.status) loc.status = o.status;
  }
  return [...out.values()];
}

/** Returns human-readable problems with the dataset. Run it in a test. */
export function validateLocations(
  locations: MapLocation[],
  factions: Record<string, Faction>,
): string[] {
  const problems: string[] = [];
  const ids = new Set(locations.map((l) => l.id));
  const seenCoords = new Map<string, string>();

  for (const l of locations) {
    if (l.parentId === l.id)
      problems.push(`${l.id}: parentId points to itself`);
    else if (l.parentId && !ids.has(l.parentId))
      problems.push(`${l.id}: parentId "${l.parentId}" does not exist`);

    if (l.controllingFactionId && !factions[l.controllingFactionId])
      problems.push(`${l.id}: unknown faction "${l.controllingFactionId}"`);

    const { x, y } = l.mapCoords;
    if (x < 0 || x > 1000 || y < 0 || y > 1000)
      problems.push(`${l.id}: mapCoords outside the 0..1000 grid`);

    const key = `${x},${y}`;
    const clash = seenCoords.get(key);
    if (clash) problems.push(`${l.id}: same mapCoords as ${clash}`);
    else seenCoords.set(key, l.id);
  }
  return problems;
}
