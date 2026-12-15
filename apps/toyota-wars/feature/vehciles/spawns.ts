import { COMBAT_CONFIG } from "@toyota/combat";
import { createSpawns } from "@/lib/map/map.spawns";
import { PLAINS_MAP } from "@/lib/map/maps/plains";
import { createPlayerSupportSquad } from "@/lib/squad/player-squad";
import { BattleRoster, type RosterSquadSpawn } from "@/lib/squad/squad.roster";

export const ALLY_SPAWNS = createSpawns(PLAINS_MAP.allySpawns);

export const OPPONENT_SPAWNS = createSpawns(PLAINS_MAP.opponentSpawns);

export const SKIRMISH_SQUADS: readonly RosterSquadSpawn[] = [
  {
    id: "vanguard",
    team: "ally",
    initialOrder: "follow",
    units: ALLY_SPAWNS.map((spawn) => ({
      template: "medium",
      spawn,
      maxHealth: COMBAT_CONFIG.MAX_HEALTH,
    })),
  },
  {
    id: "warband",
    team: "enemy",
    initialOrder: "attack",
    units: OPPONENT_SPAWNS.map((spawn, index) => ({
      template: "medium",
      spawn,
      maxHealth: COMBAT_CONFIG.MAX_HEALTH,
      isLeader: index === 0,
    })),
  },
];

export function createSkirmishRoster(): BattleRoster {
  const roster = new BattleRoster();
  roster.registerPlayer(
    COMBAT_CONFIG.PLAYER_ID,
    COMBAT_CONFIG.PLAYER_MAX_HEALTH,
  );
  for (const squad of SKIRMISH_SQUADS) roster.addSquad(squad);
  roster.addSquad(
    createPlayerSupportSquad(
      { x: PLAINS_MAP.player.spawn[0], z: PLAINS_MAP.player.spawn[1] },
      PLAINS_MAP.player.heading,
    ),
  );
  return roster;
}
