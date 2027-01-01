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
import { isCoreSquadId } from "@/lib/squad/player-squad";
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

  // Assign a single unified escort slot sequence (1 = left flank, 2 = right flank,
  // 3 = rear guard directly behind player, 4+ = trailing regular allies).
  // Core squad units (deployed crewmates + AI-controlled primary vehicle after
  // switching) are always prioritized into Slots 1–3 ahead of regular ally squads.
  const formationSlotOverrides = useMemo(() => {
    const slots = new Map<string, number>();
    if (allyHoldPosition) return slots;

    const coreSquads: RosterSquad[] = [];
    const regularSquads: RosterSquad[] = [];
    for (const squad of data.squads) {
      if (squad.holdPosition) continue;
      if (isCoreSquadId(squad.id)) {
        coreSquads.push(squad);
      } else {
        regularSquads.push(squad);
      }
    }

    let nextSlot = 1;
    for (const squad of [...coreSquads, ...regularSquads]) {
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
