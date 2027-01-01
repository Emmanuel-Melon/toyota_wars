import { COMBAT_CONFIG } from "@toyota/combat";
import { BattleRoster } from "@/lib/squad/squad.roster";

/**
 * Initial roster used while on the menu before a mission starts.
 * Missions own all enemy, allied, and accompanying core-squad forces.
 */
export function createInitialRoster(): BattleRoster {
  const roster = new BattleRoster();
  roster.registerPlayer(
    COMBAT_CONFIG.PLAYER_ID,
    COMBAT_CONFIG.PLAYER_MAX_HEALTH,
  );
  return roster;
}
