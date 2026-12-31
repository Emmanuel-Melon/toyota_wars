// apps/toyota-wars/feature/vehciles/components/ally-vehicles.tsx
"use client";

import { useCallback, useMemo } from "react";
import {
  usePlayerBody,
  usePlayerVitals,
} from "@/store/player/player-selectors";
import {
  useCombatHealth,
  useSquadOrders,
} from "@/store/combat/combat-selectors";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import type { Obstacle } from "@/lib/movement/movement.types";
import type { RosterSquad } from "@/lib/squad/squad.roster";
import { useTeamSquadVehicles } from "../../squad/hooks/use-team-squad-vehicles";
import { SquadVehiclesList } from "../../squad/components/squad-vehicles-list";
import {
  directiveForInitialOrder,
  type SquadShared,
} from "../../squad/components/squad-vehicles";
import { EMPTY_UNITS } from "../../squad/squad-vehicles.utils";

type AllyVehiclesProps = {
  obstacles?: readonly Obstacle[];
};

export function AllyVehicles({ obstacles }: AllyVehiclesProps) {
  const { health, partHealth } = useCombatHealth();
  const controlledUnitId = useCombatStore((state) => state.controlledUnitId);
  const {
    allyDirective,
    allyOrdersIssued,
    allyHoldPosition,
    allyFormation,
    fireDesignation,
    attackOrder,
    allyMoveOrder,
  } = useSquadOrders();
  const leader = usePlayerBody();
  const { destroyed } = usePlayerVitals();
  const data = useTeamSquadVehicles("ally");
  const squadObstacles = obstacles ?? data.obstacles;

  // Assign a single unified escort slot sequence (1 = left-ahead, 2 = right-ahead,
  // 3+ = trailing behind) across all living non-holding ally units following the
  // player so multiple ally squads never fight over the same flank positions and
  // the player always keeps two flankers when at least two allies are alive.
  const formationSlotOverrides = useMemo(() => {
    const slots = new Map<string, number>();
    let nextSlot = 1;
    for (const squad of data.squads) {
      if (squad.holdPosition || allyHoldPosition) continue;
      const units = data.unitsBySquad.get(squad.id) ?? EMPTY_UNITS;
      for (const unit of units) {
        if (unit.id === controlledUnitId) continue;
        if ((health[unit.id] ?? unit.maxHealth) <= 0) continue;
        slots.set(unit.id, nextSlot++);
      }
    }
    return slots;
  }, [
    allyHoldPosition,
    controlledUnitId,
    data.squads,
    data.unitsBySquad,
    health,
  ]);

  const buildShared = useCallback(
    (squad: RosterSquad): SquadShared => {
      const holdPosition = squad.holdPosition || allyHoldPosition;
      return {
        leader: holdPosition || destroyed ? null : leader,
        obstacles: squadObstacles,
        bound: data.bound,
        formationType: allyFormation,
        formationSlotOverrides,
        holdFormation: squad.holdFormation,
        holdPosition,
        directive: allyOrdersIssued
          ? allyDirective
          : directiveForInitialOrder(squad.initialOrder),
        isExplicitOrder: allyOrdersIssued,
        fireDesignation,
        attackOrder,
        moveOrder: allyMoveOrder ?? null,
      };
    },
    [
      leader,
      destroyed,
      squadObstacles,
      data.bound,
      allyFormation,
      formationSlotOverrides,
      allyDirective,
      allyOrdersIssued,
      allyHoldPosition,
      fireDesignation,
      attackOrder,
      allyMoveOrder,
    ],
  );

  return (
    <SquadVehiclesList
      squads={data.squads}
      unitsBySquad={data.unitsBySquad}
      health={health}
      partHealth={partHealth}
      buildShared={buildShared}
    />
  );
}
