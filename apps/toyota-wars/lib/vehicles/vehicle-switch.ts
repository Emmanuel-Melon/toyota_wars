import {
  COMBAT_CONFIG,
  partId,
  partMaxHealth,
  VEHICLE_PARTS,
  type HealthMap,
  type PartHealthMap,
  type VehiclePart,
} from "@toyota/combat";
import { INITIAL_ORDER, type FormationType } from "@toyota/missions";
import type { VehicleSpawn } from "@/lib/map/map.types";
import {
  UNIT_TEMPLATES,
  type UnitTemplateId,
} from "@/lib/missions/data/templates";
import {
  PLAYER_AI_SQUAD_ID,
  PLAYER_PRIMARY_CHARACTER_ID,
  controllableUnitIds,
} from "@/lib/squad/player-squad";
import type { RosterSquadSpawn, RosterUnit } from "@/lib/squad/squad.roster";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";

export { PLAYER_AI_SQUAD_ID };

export type ControlledVehicleSnapshot = {
  unitId: string;
  loadout: VehicleLoadout;
  maxHealth: number;
  health: number;
  partHealth: PartHealthMap;
  position: [number, number];
  heading: number;
  palette: VehicleSpawn["palette"];
};

export type ProjectedPartHealth = Partial<Record<VehiclePart, number>>;

export function templateForLoadout(loadout: VehicleLoadout): UnitTemplateId {
  const match = Object.values(UNIT_TEMPLATES).find(
    (template) => template.model === loadout.model,
  );
  return match?.id ?? "medium";
}

export function remapPartHealth(
  id: string,
  projected: ProjectedPartHealth,
  maxHealth: number,
): PartHealthMap {
  const next: PartHealthMap = {};
  for (const part of VEHICLE_PARTS) {
    const max = partMaxHealth(part, maxHealth);
    next[partId(id, part)] = Math.max(0, Math.min(projected[part] ?? max, max));
  }
  return next;
}

/**
 * Cycles through the player's fixed four-vehicle squad: the primary player
 * vehicle plus the three supporting vehicles. Any other ally is ignored.
 */
export function nextSwitchTargetId(
  units: readonly RosterUnit[],
  health: HealthMap,
  currentId: string,
  companionId: string | null,
): string | null {
  const ordered = controllableUnitIds(currentId, companionId, units);
  if (ordered.length <= 1) return null;

  const maxHealthById = new Map<string, number>();
  for (const unit of units) maxHealthById.set(unit.id, unit.maxHealth);

  const isAlive = (id: string) =>
    (health[id] ?? maxHealthById.get(id) ?? COMBAT_CONFIG.MAX_HEALTH) > 0;

  const currentIndex = ordered.indexOf(currentId);
  for (let step = 1; step <= ordered.length; step += 1) {
    const index = (currentIndex + step) % ordered.length;
    const id = ordered[index];
    if (id === currentId) continue;
    if (isAlive(id)) return id;
  }
  return null;
}

export function createPlayerAiSquad(
  snapshot: ControlledVehicleSnapshot,
): RosterSquadSpawn {
  return {
    id: PLAYER_AI_SQUAD_ID,
    team: "ally",
    initialOrder: INITIAL_ORDER.FOLLOW,
    formationType: "wedge" as FormationType,
    formationSpacing: 14,
    holdFormation: false,
    holdPosition: false,
    fireMode: "normal",
    units: [
      {
        characterId: PLAYER_PRIMARY_CHARACTER_ID,
        template: templateForLoadout(snapshot.loadout),
        maxHealth: snapshot.maxHealth,
        spawn: {
          formationOffset: undefined,
          position: snapshot.position,
          rotationY: snapshot.heading,
          palette: snapshot.palette,
          model: snapshot.loadout.model,
          weapon: snapshot.loadout.weapon,
          platform: snapshot.loadout.platform,
        },
      },
    ],
  };
}
