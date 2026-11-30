"use client";

import { useGameFrame } from "@/render-loop";
import {
  COMBAT_CONFIG,
  partHealthRatio,
  projectPartHealth,
  VEHICLE_PARTS,
  WRECK_LOOT,
} from "@toyota/combat";
import { useBattle } from "@/context/battle-context";
import { useCombatStoreApi } from "@/store/combat-store-provider";
import { usePlayerStoreApi } from "@/store/player-store-provider";

export function WreckPickupSystem() {
  const { wrecks } = useBattle();
  const combatApi = useCombatStoreApi();
  const playerApi = usePlayerStoreApi();

  useGameFrame(() => {
    const {
      playerBody,
      playerAmmo,
      playerMaxHealth,
      refillAmmo,
      playerControlsLocked,
    } = playerApi.getState();
    if (playerControlsLocked) return;

    const { health, partHealth, controlledUnitId, roster } =
      combatApi.getState();
    const playerHealth = health[controlledUnitId] ?? playerMaxHealth;
    const projectedParts = projectPartHealth(
      partHealth,
      controlledUnitId,
      playerMaxHealth,
    );
    const healthUseful =
      playerHealth < playerMaxHealth ||
      VEHICLE_PARTS.some(
        (part) =>
          partHealthRatio(
            projectedParts[part],
            part,
            playerMaxHealth,
          ) < 1,
      );

    const wreck = wrecks.findNear(
      playerBody.position,
      COMBAT_CONFIG.WRECK_PICKUP_RADIUS,
      "enemy",
      (candidate) => {
        if (!candidate.loot) return false;
        return candidate.loot.type === WRECK_LOOT.AMMO
          ? playerAmmo.current < COMBAT_CONFIG.MAX_AMMO
          : healthUseful;
      },
    );
    if (!wreck?.loot) return;

    if (wreck.loot.type === WRECK_LOOT.AMMO) {
      if (refillAmmo(wreck.loot.amount) > 0) {
        wrecks.collect(wreck);
      }
      return;
    }

    if (roster.healUnit(controlledUnitId, wreck.loot.amount) > 0) {
      wrecks.collect(wreck);
    }
  }, "postSimSync");

  return null;
}
