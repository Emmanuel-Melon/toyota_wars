// apps/toyota-wars/feature/vehciles/components/ally-vehicles.tsx
"use client";

import { useCallback } from "react";
import {
  usePlayerBody,
  usePlayerVitals,
} from "@/store/player/player-selectors";
import {
  useCombatHealth,
  useSquadOrders,
} from "@/store/combat/combat-selectors";
import type { Obstacle } from "@/lib/movement/movement.types";
import type { RosterSquad } from "@/lib/squad/squad.roster";
import { useTeamSquadVehicles } from "../../squad/hooks/use-team-squad-vehicles";
import { SquadVehiclesList } from "../../squad/components/squad-vehicles-list";
import {
  directiveForInitialOrder,
  type SquadShared,
} from "../../squad/components/squad-vehicles";

type AllyVehiclesProps = {
  obstacles?: readonly Obstacle[];
};

export function AllyVehicles({ obstacles }: AllyVehiclesProps) {
  const { health, partHealth } = useCombatHealth();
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

  const buildShared = useCallback(
    (squad: RosterSquad): SquadShared => {
      const holdPosition = squad.holdPosition || allyHoldPosition;
      return {
        leader: holdPosition || destroyed ? null : leader,
        obstacles: squadObstacles,
        bound: data.bound,
        formationType: allyFormation,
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
