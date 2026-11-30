"use client";

import { useShallow } from "zustand/react/shallow";
import { useCombatStore } from "./combat-store";

/**
 * HUD hook: ammo, kill count, controlled vehicle, and match status.
 * Does NOT re-render on squad directive, formation, or fire designation changes.
 */
export function useCombatHud() {
  return useCombatStore(
    useShallow((s) => ({
      currentAmmo: s.stats.currentAmmo,
      maxAmmo: s.maxAmmo,
      enemiesDestroyed: s.stats.enemiesDestroyed,
      controlledUnitId: s.controlledUnitId,
      livingAllies: s.livingAllies,
      livingEnemies: s.livingEnemies,
      winner: s.winner,
      setControlledUnitId: s.setControlledUnitId,
      requestVehicleSwitch: s.requestVehicleSwitch,
      resetBattle: s.resetBattle,
    })),
  );
}

/**
 * Squad orders hook: directives, attack orders, formation, and fire designations.
 * Does NOT re-render on ammo ticks or hit markers.
 */
export function useSquadOrders() {
  return useCombatStore(
    useShallow((s) => ({
      allyDirective: s.allyDirective,
      allyOrdersIssued: s.allyOrdersIssued,
      attackOrder: s.attackOrder,
      allyFormation: s.allyFormation,
      fireDesignation: s.fireDesignation,
      onAllyDirectiveChange: s.onAllyDirectiveChange,
      issueAllyAttack: s.issueAllyAttack,
      clearAllyAttackOrder: s.clearAllyAttackOrder,
      onAllyFormationChange: s.onAllyFormationChange,
      designateFire: s.designateFire,
      clearFireDesignation: s.clearFireDesignation,
    })),
  );
}

/**
 * Combat events & damage/kill handlers for weapons, hitboxes, and AI/mission systems.
 */
export function useCombatEvents() {
  return useCombatStore(
    useShallow((s) => ({
      events: s.events,
      roster: s.roster,
      units: s.units,
      squads: s.squads,
      resetEpoch: s.resetEpoch,
      onHit: s.onHit,
      onKill: s.onKill,
      getHealth: s.getHealth,
      recordPlayerDamage: s.recordPlayerDamage,
      getPlayerAggro: s.getPlayerAggro,
      setCurrentAmmo: s.setCurrentAmmo,
    })),
  );
}