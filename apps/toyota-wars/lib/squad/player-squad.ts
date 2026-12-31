// apps/toyota-wars/lib/squad/player-squad.ts
import { COMBAT_CONFIG } from "@toyota/combat";
import squadData from "@/data/world/squad.json";
import { ALLY_PALETTES } from "@/lib/palettes";
import type { VehicleSpawn } from "@/lib/map/map.types";
import {
  UNIT_TEMPLATES,
  type UnitTemplateId,
} from "@/lib/missions/data/templates";
import type { VehicleModelId } from "@/lib/vehicles/vehicle.types";
import { rosterUnitId, type RosterSquadSpawn } from "./squad.roster";

type SquadMemberData = {
  characterId: string;
  slot: number;
  vehicle: {
    name?: string;
    role?: string;
    model?: string;
    template?: string;
  };
};

export const PLAYER_SUPPORT_SQUAD_ID = "player-squad";

const MEMBERS = squadData.members as unknown as readonly SquadMemberData[];

const PRIMARY_MEMBER =
  MEMBERS.find((member) => member.slot === 1) ?? MEMBERS[0];

const SUPPORT_MEMBERS = MEMBERS.filter(
  (member) => member.characterId !== PRIMARY_MEMBER.characterId,
).sort((a, b) => a.slot - b.slot);

export const PLAYER_PRIMARY_CHARACTER_ID = PRIMARY_MEMBER.characterId;

export const PLAYER_SUPPORT_CHARACTER_IDS = SUPPORT_MEMBERS.map(
  (member) => member.characterId,
);

export const PLAYER_SUPPORT_UNIT_IDS = SUPPORT_MEMBERS.map((_, index) =>
  rosterUnitId("ally", PLAYER_SUPPORT_SQUAD_ID, index),
);

export const PLAYER_CONTROLLABLE_UNIT_COUNT = 1 + SUPPORT_MEMBERS.length;

// Offset in the player's local frame: +x right, +z ahead (matches Wedge escort formation).
const SUPPORT_LOCAL_OFFSETS: readonly (readonly [number, number])[] = [
  [-14, 2],
  [14, 2],
  [0, -14],
];

// Spacious courtyard marshalling offsets behind the player at the base gate.
const BASE_COURTYARD_OFFSETS: readonly (readonly [number, number])[] = [
  [-6.0, -9.0],
  [6.0, -9.0],
  [0.0, -17.0],
];

export function playerSupportUnitId(index: number): string {
  return rosterUnitId("ally", PLAYER_SUPPORT_SQUAD_ID, index);
}

export function isPlayerSupportUnitId(unitId: string): boolean {
  return PLAYER_SUPPORT_UNIT_IDS.includes(unitId);
}

export function characterIdForUnitId(unitId: string): string | null {
  if (unitId === COMBAT_CONFIG.PLAYER_ID) return PLAYER_PRIMARY_CHARACTER_ID;
  const index = PLAYER_SUPPORT_UNIT_IDS.indexOf(unitId);
  if (index < 0) return null;
  return PLAYER_SUPPORT_CHARACTER_IDS[index] ?? null;
}

export function characterIdForControlledUnit(
  controlledUnitId: string,
  companionId: string | null,
): string | null {
  if (
    controlledUnitId === COMBAT_CONFIG.PLAYER_ID ||
    (companionId !== null && controlledUnitId === companionId)
  ) {
    return PLAYER_PRIMARY_CHARACTER_ID;
  }
  return characterIdForUnitId(controlledUnitId);
}

export function primaryUnitIdFor(
  controlledUnitId: string,
  companionId: string | null,
): string {
  if (controlledUnitId === COMBAT_CONFIG.PLAYER_ID) {
    return COMBAT_CONFIG.PLAYER_ID;
  }
  return companionId ?? COMBAT_CONFIG.PLAYER_ID;
}

/** Ordered selectable unit ids for the player's four-vehicle squad. */
export function controllableUnitIds(
  controlledUnitId: string,
  companionId: string | null,
): string[] {
  return [
    primaryUnitIdFor(controlledUnitId, companionId),
    ...PLAYER_SUPPORT_UNIT_IDS,
  ];
}

export function unitIdForCharacterId(
  characterId: string,
  primaryUnitId: string,
): string | null {
  if (characterId === PLAYER_PRIMARY_CHARACTER_ID) return primaryUnitId;
  const index = PLAYER_SUPPORT_CHARACTER_IDS.indexOf(characterId);
  if (index < 0) return null;
  return PLAYER_SUPPORT_UNIT_IDS[index] ?? null;
}

export function createPlayerSupportSquad(
  spawn: { x: number; z: number },
  heading: number,
  options?: { compact?: boolean },
): RosterSquadSpawn {
  const forwardX = Math.sin(heading);
  const forwardZ = Math.cos(heading);
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);
  const offsets = options?.compact
    ? BASE_COURTYARD_OFFSETS
    : SUPPORT_LOCAL_OFFSETS;

  const units = SUPPORT_MEMBERS.map((member, index) => {
    const template = (member.vehicle.template ?? "medium") as UnitTemplateId;
    const model = (member.vehicle.model ??
      UNIT_TEMPLATES[template].model) as VehicleModelId;
    const offset = offsets[index] ?? [0, -10];
    const position: [number, number] = [
      spawn.x + rightX * offset[0] + forwardX * offset[1],
      spawn.z + rightZ * offset[0] + forwardZ * offset[1],
    ];

    const vehicleSpawn: VehicleSpawn = {
      position,
      rotationY: heading,
      palette: ALLY_PALETTES.sand,
      model,
      formationOffset: undefined,
    };

    return {
      template,
      spawn: vehicleSpawn,
      maxHealth: UNIT_TEMPLATES[template].maxHealth,
    };
  });

  return {
    id: PLAYER_SUPPORT_SQUAD_ID,
    team: "ally",
    initialOrder: "follow",
    formationType: "wedge",
    formationSpacing: 14,
    holdFormation: false,
    holdPosition: false,
    fireMode: "normal",
    units,
  };
}
