import {
  partId,
  partMaxHealth,
  VEHICLE_PARTS,
  type HealthMap,
  type PartHealthMap,
  type VehiclePart,
} from "@toyota/combat";
import { INITIAL_ORDER, type FormationType } from "@toyota/missions";
import type { VehicleSpawn } from "@/lib/map/map.types";
import { UNIT_TEMPLATES, type UnitTemplateId } from "@/lib/missions/data/templates";
import type {
  RosterSquadSpawn,
  RosterUnit,
} from "@/lib/squad/squad.roster";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";

export const PLAYER_AI_SQUAD_ID = "player-ai";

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
    next[partId(id, part)] = Math.max(
      0,
      Math.min(projected[part] ?? max, max),
    );
  }
  return next;
}

export function nextSwitchTargetId(
  units: readonly RosterUnit[],
  health: HealthMap,
  currentId: string,
  companionId: string | null,
): string | null {
  const candidates = units
    .filter(
      (unit) =>
        unit.team === "ally" &&
        unit.kind === "tank" &&
        unit.spawn !== null &&
        unit.id !== companionId &&
        (health[unit.id] ?? unit.maxHealth) > 0,
    )
    .sort(
      (a, b) =>
        a.squadId.localeCompare(b.squadId) ||
        a.index - b.index ||
        a.id.localeCompare(b.id),
    );
  if (candidates.length === 0) return null;

  const currentIndex = candidates.findIndex((unit) => unit.id === currentId);
  if (currentIndex >= 0 && candidates.length === 1) return null;
  return candidates[currentIndex < 0 ? 0 : (currentIndex + 1) % candidates.length]
    .id;
}

export function createPlayerAiSquad(
  snapshot: ControlledVehicleSnapshot,
): RosterSquadSpawn {
  return {
    id: PLAYER_AI_SQUAD_ID,
    team: "ally",
    initialOrder: INITIAL_ORDER.FOLLOW,
    formationType: "line" as FormationType,
    formationSpacing: 8,
    holdFormation: false,
    holdPosition: false,
    fireMode: "normal",
    units: [
      {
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
