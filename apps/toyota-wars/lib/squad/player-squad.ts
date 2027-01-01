// apps/toyota-wars/lib/squad/player-squad.ts
import { COMBAT_CONFIG } from "@toyota/combat";
import charactersData from "@/data/world/characters.json";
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
  squadRole: string;
  vehicle: {
    name?: string;
    role?: string;
    model?: string;
    template?: string;
  };
};

type CharacterData = {
  name: string;
  rank: string;
  role: string;
  callsign: string;
};

export type CoreSquadMemberInfo = {
  characterId: string;
  slot: number;
  name: string;
  rank: string;
  callsign: string;
  shortLabel: string;
  vehicleName: string;
  canonicalUnitId: string;
};

export const PLAYER_SUPPORT_SQUAD_ID = "player-squad";
export const PLAYER_AI_SQUAD_ID = "player-ai";

const MEMBERS = squadData.members as unknown as readonly SquadMemberData[];
const CHARACTERS = charactersData as Record<string, CharacterData | undefined>;

const PRIMARY_MEMBER =
  MEMBERS.find((member) => member.slot === 1) ?? MEMBERS[0];

const SUPPORT_MEMBERS = MEMBERS.filter(
  (member) => member.characterId !== PRIMARY_MEMBER.characterId,
).sort((a, b) => a.slot - b.slot);

const SUPPORT_MEMBER_BY_ID = new Map<string, SquadMemberData>(
  SUPPORT_MEMBERS.map((member) => [member.characterId, member]),
);

const SUPPORT_INDEX_BY_ID = new Map<string, number>(
  SUPPORT_MEMBERS.map((member, index) => [member.characterId, index]),
);

export const PLAYER_PRIMARY_CHARACTER_ID = PRIMARY_MEMBER.characterId;

export const PLAYER_SUPPORT_CHARACTER_IDS = SUPPORT_MEMBERS.map(
  (member) => member.characterId,
);

export const PLAYER_SUPPORT_UNIT_IDS = SUPPORT_MEMBERS.map((_, index) =>
  rosterUnitId("ally", PLAYER_SUPPORT_SQUAD_ID, index),
);

export const PLAYER_CONTROLLABLE_UNIT_COUNT = 1 + SUPPORT_MEMBERS.length;

function shortLabelFor(characterId: string, fallbackName: string): string {
  const parts = fallbackName.trim().split(/\s+/);
  const last = parts[parts.length - 1] ?? characterId;
  return last.toUpperCase();
}

const CORE_MEMBER_INFO_BY_CHARACTER = new Map<string, CoreSquadMemberInfo>(
  MEMBERS.map((member) => {
    const profile = CHARACTERS[member.characterId];
    const name = profile?.name ?? member.characterId;
    const supportIndex = SUPPORT_INDEX_BY_ID.get(member.characterId);
    const canonicalUnitId =
      supportIndex !== undefined
        ? rosterUnitId("ally", PLAYER_SUPPORT_SQUAD_ID, supportIndex)
        : COMBAT_CONFIG.PLAYER_ID;
    return [
      member.characterId,
      {
        characterId: member.characterId,
        slot: member.slot,
        name,
        rank: profile?.rank ?? "",
        callsign: profile?.callsign ?? name.toUpperCase(),
        shortLabel: shortLabelFor(member.characterId, name),
        vehicleName: member.vehicle.name ?? "Iron Jackal",
        canonicalUnitId,
      },
    ];
  }),
);

// Offset in the player's local frame: +x right, +z ahead (matches Wedge escort formation).
// Index 0 = Left Flank, Index 1 = Right Flank, Index 2 = Rear Guard (behind player).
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

export function supportUnitIdForCharacterId(
  characterId: string,
): string | null {
  const index = SUPPORT_INDEX_BY_ID.get(characterId);
  if (index === undefined) return null;
  return playerSupportUnitId(index);
}

export function isPlayerSupportUnitId(unitId: string): boolean {
  return PLAYER_SUPPORT_UNIT_IDS.includes(unitId);
}

export function isCoreSquadId(squadId: string): boolean {
  return squadId === PLAYER_SUPPORT_SQUAD_ID || squadId === PLAYER_AI_SQUAD_ID;
}

export function isCoreSquadUnitId(
  unitId: string,
  companionId: string | null = null,
): boolean {
  if (unitId === COMBAT_CONFIG.PLAYER_ID) return true;
  if (companionId !== null && unitId === companionId) return true;
  if (unitId.startsWith(`ally-${PLAYER_AI_SQUAD_ID}-`)) return true;
  return isPlayerSupportUnitId(unitId);
}

export function characterIdForUnitId(
  unitId: string,
  companionId: string | null = null,
): string | null {
  if (
    unitId === COMBAT_CONFIG.PLAYER_ID ||
    (companionId !== null && unitId === companionId) ||
    unitId.startsWith(`ally-${PLAYER_AI_SQUAD_ID}-`)
  ) {
    return PLAYER_PRIMARY_CHARACTER_ID;
  }
  const index = PLAYER_SUPPORT_UNIT_IDS.indexOf(unitId);
  if (index < 0) return null;
  return PLAYER_SUPPORT_CHARACTER_IDS[index] ?? null;
}

export function coreSquadMemberForCharacterId(
  characterId: string,
): CoreSquadMemberInfo | null {
  return CORE_MEMBER_INFO_BY_CHARACTER.get(characterId) ?? null;
}

export function coreSquadMemberForUnitId(
  unitId: string,
  companionId: string | null = null,
): CoreSquadMemberInfo | null {
  const characterId = characterIdForUnitId(unitId, companionId);
  if (!characterId) return null;
  return CORE_MEMBER_INFO_BY_CHARACTER.get(characterId) ?? null;
}

export function characterIdForControlledUnit(
  controlledUnitId: string,
  companionId: string | null,
): string | null {
  return characterIdForUnitId(controlledUnitId, companionId);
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

/**
 * Returns the deployed support unit IDs currently present in the battle roster,
 * preserving their roster order.
 */
export function deployedSupportUnitIds(
  units: readonly { id: string; squadId: string }[],
): string[] {
  return units
    .filter(
      (unit) =>
        unit.squadId === PLAYER_SUPPORT_SQUAD_ID &&
        isPlayerSupportUnitId(unit.id),
    )
    .map((unit) => unit.id);
}

/**
 * Ordered selectable unit ids for the player's currently deployed core squad:
 * primary vehicle + any deployed accompanying crew members.
 */
export function controllableUnitIds(
  controlledUnitId: string,
  companionId: string | null,
  units?: readonly { id: string; squadId: string }[],
): string[] {
  const supportIds = units
    ? deployedSupportUnitIds(units)
    : PLAYER_SUPPORT_UNIT_IDS;
  return [primaryUnitIdFor(controlledUnitId, companionId), ...supportIds];
}

/**
 * Returns character IDs for all deployed (and optionally living) core squad
 * members, including the player's primary character.
 */
export function deployedCoreCharacterIds(
  units: readonly { id: string; squadId: string; maxHealth: number }[],
  health: Readonly<Record<string, number>>,
  controlledUnitId: string,
  companionId: string | null,
  aliveOnly = true,
): string[] {
  const unitById = new Map(units.map((u) => [u.id, u]));
  const result: string[] = [];

  for (const unitId of controllableUnitIds(
    controlledUnitId,
    companionId,
    units,
  )) {
    const unit = unitById.get(unitId);
    if (!unit && unitId !== controlledUnitId) continue;
    if (aliveOnly) {
      const hp = health[unitId] ?? unit?.maxHealth ?? COMBAT_CONFIG.MAX_HEALTH;
      if (hp <= 0) continue;
    }
    const charId = characterIdForUnitId(unitId, companionId);
    if (charId && !result.includes(charId)) {
      result.push(charId);
    }
  }

  return result;
}

export function unitIdForCharacterId(
  characterId: string,
  primaryUnitId: string,
): string | null {
  if (characterId === PLAYER_PRIMARY_CHARACTER_ID) return primaryUnitId;
  return supportUnitIdForCharacterId(characterId);
}

/**
 * Creates the player's accompanying core squad for the specified crew character
 * IDs. Defaults to solo (empty crew -> returns `null`) so accompaniment is
 * always explicitly configured per mission.
 */
export function createPlayerSupportSquad(
  spawn: { x: number; z: number },
  heading: number,
  options?: { compact?: boolean; crew?: readonly string[] },
): RosterSquadSpawn | null {
  const crewIds = options?.crew ?? [];
  if (crewIds.length === 0) return null;

  const selectedMembers: SquadMemberData[] = [];
  const seen = new Set<string>();
  for (const id of crewIds) {
    if (seen.has(id)) continue;
    const member = SUPPORT_MEMBER_BY_ID.get(id);
    if (!member) continue;
    seen.add(id);
    selectedMembers.push(member);
  }

  if (selectedMembers.length === 0) return null;

  const forwardX = Math.sin(heading);
  const forwardZ = Math.cos(heading);
  const rightX = Math.cos(heading);
  const rightZ = -Math.sin(heading);
  const offsets = options?.compact
    ? BASE_COURTYARD_OFFSETS
    : SUPPORT_LOCAL_OFFSETS;

  const units = selectedMembers.map((member, deployedIndex) => {
    const template = (member.vehicle.template ?? "medium") as UnitTemplateId;
    const model = (member.vehicle.model ??
      UNIT_TEMPLATES[template].model) as VehicleModelId;
    const offset = offsets[deployedIndex] ?? [0, -14 - deployedIndex * 6];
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
      id: supportUnitIdForCharacterId(member.characterId) ?? undefined,
      characterId: member.characterId,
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
