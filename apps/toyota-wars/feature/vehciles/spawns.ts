import { COMBAT_CONFIG } from "@toyota/combat";
import { PLAINS_MAP } from "@/lib/map/maps/plains";
import { createPlayerSupportSquad } from "@/lib/squad/player-squad";
import { BattleRoster } from "@/lib/squad/squad.roster";

/**
 * Initial roster used while on the menu before a mission starts.
 * Missions own all enemy and allied forces (via authored squads + AI Director).
 */
export function createInitialRoster(): BattleRoster {
  const roster = new BattleRoster();
  roster.registerPlayer(
    COMBAT_CONFIG.PLAYER_ID,
    COMBAT_CONFIG.PLAYER_MAX_HEALTH,
  );
  roster.addSquad(
    createPlayerSupportSquad(
      { x: PLAINS_MAP.player.spawn[0], z: PLAINS_MAP.player.spawn[1] },
      PLAINS_MAP.player.heading,
    ),
  );
  return roster;
}
