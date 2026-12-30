// apps/toyota-wars/store/combat-selectors.ts
"use client";

import { useShallow } from "zustand/react/shallow";
import { RADAR_UNIT_ID } from "@/lib/missions/data/radar";
import { useCombatStore } from "./combat-store-provider";

export function useCombatHud() {
  return useCombatStore(
    useShallow((s) => ({
      stats: s.stats,
      currentAmmo: s.stats.currentAmmo,
      reserveAmmo: s.stats.reserveAmmo,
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

export function useCombatTelemetry() {
  return useCombatStore(
    useShallow((s) => ({
      enemiesDestroyed: s.stats.enemiesDestroyed,
      livingAllies: s.livingAllies,
      livingEnemies: s.livingEnemies,
    })),
  );
}

export function useCombatAmmo() {
  return useCombatStore(
    useShallow((s) => ({
      currentAmmo: s.stats.currentAmmo,
      reserveAmmo: s.stats.reserveAmmo,
      maxAmmo: s.maxAmmo,
    })),
  );
}

export function useCombatBarkState() {
  return useCombatStore(
    useShallow((s) => ({
      reserveAmmo: s.stats.reserveAmmo,
      winner: s.winner,
    })),
  );
}

export function useSquadOrders() {
  return useCombatStore(
    useShallow((s) => ({
      allyDirective: s.allyDirective,
      allyOrdersIssued: s.allyOrdersIssued,
      allyHoldPosition: s.allyHoldPosition,
      attackOrder: s.attackOrder,
      allyMoveOrder: s.allyMoveOrder,
      allyFormation: s.allyFormation,
      fireDesignation: s.fireDesignation,
      onAllyDirectiveChange: s.onAllyDirectiveChange,
      issueAllyHoldPosition: s.issueAllyHoldPosition,
      issueAllyAttack: s.issueAllyAttack,
      clearAllyAttackOrder: s.clearAllyAttackOrder,
      issueAllyMove: s.issueAllyMove,
      clearAllyMoveOrder: s.clearAllyMoveOrder,
      onAllyFormationChange: s.onAllyFormationChange,
      designateFire: s.designateFire,
      clearFireDesignation: s.clearFireDesignation,
    })),
  );
}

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

export function useCombatHealth() {
  return useCombatStore(
    useShallow((s) => ({
      health: s.health,
      partHealth: s.partHealth,
    })),
  );
}

export function useCombatOutcome() {
  return useCombatStore(
    useShallow((s) => ({
      winner: s.winner,
      livingAllies: s.livingAllies,
      livingEnemies: s.livingEnemies,
    })),
  );
}

export function useCombatControl() {
  return useCombatStore(
    useShallow((s) => ({
      controlledUnitId: s.controlledUnitId,
      vehicleSwitchRequest: s.vehicleSwitchRequest,
      playerCompanionId: s.playerCompanionId,
      setControlledUnitId: s.setControlledUnitId,
      requestVehicleSwitch: s.requestVehicleSwitch,
      setPlayerCompanionId: s.setPlayerCompanionId,
    })),
  );
}

export function useCombatVitals() {
  return useCombatStore(
    useShallow((s) => ({
      health: s.health,
      partHealth: s.partHealth,
      controlledUnitId: s.controlledUnitId,
    })),
  );
}

export function useCombatTargeting() {
  return useCombatStore(
    useShallow((s) => ({
      fireDesignation: s.fireDesignation,
      attackOrder: s.attackOrder,
      allyMoveOrder: s.allyMoveOrder,
      designateFire: s.designateFire,
      clearFireDesignation: s.clearFireDesignation,
      clearAllyAttackOrder: s.clearAllyAttackOrder,
    })),
  );
}

export function useReconMarks() {
  return useCombatStore((s) => s.reconMarks);
}

export function useAutoReconMarked() {
  return useCombatStore((s) => s.autoReconMarked);
}

export function useContactLocked() {
  return useCombatStore((s) => s.contactLocked);
}

export function useCombatRoster() {
  return useCombatStore(
    useShallow((s) => ({
      roster: s.roster,
      events: s.events,
      units: s.units,
      squads: s.squads,
      resetEpoch: s.resetEpoch,
      resetBattle: s.resetBattle,
    })),
  );
}

export function useEnemySquadDirectives() {
  return useCombatStore((s) => s.enemySquadDirectives);
}

export function useCombatRadarOnline() {
  return useCombatStore((s) => {
    const radarUnit = s.units.find((unit) => unit.id === RADAR_UNIT_ID);
    const radarHealth = radarUnit
      ? (s.health[RADAR_UNIT_ID] ?? radarUnit.maxHealth)
      : 0;
    return !radarUnit || radarHealth > 0;
  });
}
