"use client";

import { useCallback, useMemo } from "react";
import squadData from "@/data/world/squad.json";
import {
  useCombatControl,
  useCombatHealth,
  useCombatRoster,
} from "@/store/combat/combat-selectors";
import {
  PLAYER_PRIMARY_CHARACTER_ID,
  characterIdForControlledUnit,
  primaryUnitIdFor,
  unitIdForCharacterId,
} from "@/lib/squad/player-squad";
import type {
  CharacterId,
  SquadMemberRuntimeState,
} from "./squad-hud.types";

export function useSquadRoster() {
  const { controlledUnitId, playerCompanionId, requestVehicleSwitch } =
    useCombatControl();
  const { health } = useCombatHealth();
  const { roster } = useCombatRoster();

  const primaryUnitId = primaryUnitIdFor(controlledUnitId, playerCompanionId);
  const activeCharacterId = (characterIdForControlledUnit(
    controlledUnitId,
    playerCompanionId,
  ) ?? PLAYER_PRIMARY_CHARACTER_ID) as CharacterId;

  const memberStates = useMemo(() => {
    const states: Record<string, SquadMemberRuntimeState> = {};
    for (const member of squadData.members) {
      const characterId = member.characterId as CharacterId;
      const unitId = unitIdForCharacterId(characterId, primaryUnitId);
      const maxHealth = unitId
        ? (roster.getUnit(unitId)?.maxHealth ?? 1)
        : 1;
      const current = unitId ? health[unitId] : undefined;
      const value = current ?? maxHealth;

      states[characterId] = {
        characterId,
        healthRatio: maxHealth > 0 ? Math.max(0, Math.min(1, value / maxHealth)) : 0,
        isDowned: unitId ? value <= 0 : true,
      };
    }
    return states;
  }, [health, primaryUnitId, roster]);

  const onSelectCharacter = useCallback(
    (characterId: CharacterId) => {
      const unitId = unitIdForCharacterId(characterId, primaryUnitId);
      if (!unitId) return;
      requestVehicleSwitch("select", unitId);
    },
    [primaryUnitId, requestVehicleSwitch],
  );

  return { activeCharacterId, memberStates, onSelectCharacter };
}
