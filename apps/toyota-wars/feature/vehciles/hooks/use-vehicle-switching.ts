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
import { controllableUnitIds } from "@/lib/squad/player-squad";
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
  const { possessVehicle, transferUnitAmmo } = usePlayerActions();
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

    let targetId: string | null = null;
    if (vehicleSwitchRequest.action === "return") {
      targetId = companionId;
    } else if (vehicleSwitchRequest.action === "select") {
      targetId = vehicleSwitchRequest.targetUnitId ?? null;
      if (
        targetId === COMBAT_CONFIG.PLAYER_ID &&
        controlledUnitId !== COMBAT_CONFIG.PLAYER_ID
      ) {
        targetId = companionId ?? COMBAT_CONFIG.PLAYER_ID;
      }
    } else {
      targetId = nextSwitchTargetId(
        units,
        health,
        controlledUnitId,
        companionId,
      );
    }

    if (!targetId || targetId === controlledUnitId) return;
    if (
      !controllableUnitIds(controlledUnitId, companionId, units).includes(
        targetId,
      )
    ) {
      return;
    }

    const targetUnit = roster.getUnit(targetId);
    if (!targetUnit?.spawn) return;
    if ((health[targetId] ?? targetUnit.maxHealth) <= 0) return;
    const targetBody = registry.get(targetId);
    if (!targetBody) return;

    if (controlledUnitId === COMBAT_CONFIG.PLAYER_ID) {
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
      transferUnitAmmo(controlledUnitId, addedId);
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
    transferUnitAmmo,
    registry,
    roster,
    setPlayerCompanionId,
    units,
    vehicleSwitchRequest,
  ]);
}
