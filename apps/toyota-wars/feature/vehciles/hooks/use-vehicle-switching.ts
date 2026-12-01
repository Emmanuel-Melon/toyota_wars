"use client";

import { useEffect, useRef } from "react";
import { COMBAT_CONFIG } from "@toyota/combat";
import { useBattle } from "@/store/battle/battle-selectors";
import {
  useCombatControl,
  useCombatRoster,
  useCombatVitals,
} from "@/store/combat/combat-selectors";
import {
  usePlayerActions,
  usePlayerBody,
  usePlayerIdentity,
  usePlayerVitals,
} from "@/store/player/player-selectors";
import { PLAYER_PALETTE } from "@/lib/palettes";
import { resolveVehicleLoadout } from "@/lib/vehicles/vehicle.config";
import {
  PLAYER_AI_SQUAD_ID,
  createPlayerAiSquad,
  nextSwitchTargetId,
  remapPartHealth,
} from "@/lib/vehicles/vehicle-switch";

export function useVehicleSwitching(): void {
  const { units, roster } = useCombatRoster();
  const { health, controlledUnitId } = useCombatVitals();
  const { vehicleSwitchRequest, playerCompanionId, setPlayerCompanionId } =
    useCombatControl();
  const { registry } = useBattle();
  const playerBody = usePlayerBody();
  const { playerLoadout, playerMaxHealth } = usePlayerIdentity();
  const { playerHealth, playerPartHealth } = usePlayerVitals();
  const { possessVehicle } = usePlayerActions();
  const processedSequence = useRef(0);

  useEffect(() => {
    if (
      !vehicleSwitchRequest ||
      vehicleSwitchRequest.seq <= processedSequence.current
    ) {
      return;
    }
    processedSequence.current = vehicleSwitchRequest.seq;

    const companionId = playerCompanionId;
    if (vehicleSwitchRequest.action === "return") {
      if (!companionId) return;
      const companionUnit = roster.getUnit(companionId);
      const companionBody = registry.get(companionId);
      if (
        !companionUnit?.spawn ||
        !companionBody ||
        (health[companionId] ?? companionUnit.maxHealth) <= 0
      ) {
        return;
      }
      possessVehicle({
        unitId: companionId,
        loadout: resolveVehicleLoadout(companionUnit.spawn),
        maxHealth: companionUnit.maxHealth,
        position: [companionBody.position.x, companionBody.position.z],
        heading: companionBody.body.heading,
      });
      return;
    }

    const targetId = nextSwitchTargetId(
      units,
      health,
      controlledUnitId,
      companionId,
    );
    if (!targetId) return;
    const targetUnit = roster.getUnit(targetId);
    const targetBody = registry.get(targetId);
    if (!targetUnit?.spawn || !targetBody) return;

    if (controlledUnitId === COMBAT_CONFIG.PLAYER_ID && !companionId) {
      const currentUnit = roster.getUnit(controlledUnitId);
      const snapshot = {
        unitId: controlledUnitId,
        loadout: playerLoadout,
        maxHealth: playerMaxHealth,
        health: playerHealth,
        partHealth: remapPartHealth(
          controlledUnitId,
          playerPartHealth,
          playerMaxHealth,
        ),
        position: [playerBody.position.x, playerBody.position.z] as [
          number,
          number,
        ],
        heading: playerBody.heading,
        palette: currentUnit?.spawn?.palette ?? PLAYER_PALETTE,
      };
      roster.removeSquad(PLAYER_AI_SQUAD_ID);
      const added = roster.addSquad(createPlayerAiSquad(snapshot));
      const addedId = added[0]?.id;
      if (!addedId) return;
      setPlayerCompanionId(addedId);
      roster.setUnitVitals(
        addedId,
        playerHealth,
        remapPartHealth(addedId, playerPartHealth, playerMaxHealth),
      );
    }

    possessVehicle({
      unitId: targetId,
      loadout: resolveVehicleLoadout(targetUnit.spawn),
      maxHealth: targetUnit.maxHealth,
      position: [targetBody.position.x, targetBody.position.z],
      heading: targetBody.body.heading,
    });
  }, [
    controlledUnitId,
    health,
    playerBody,
    playerHealth,
    playerLoadout,
    playerMaxHealth,
    playerPartHealth,
    playerCompanionId,
    possessVehicle,
    registry,
    roster,
    setPlayerCompanionId,
    units,
    vehicleSwitchRequest,
  ]);
}
