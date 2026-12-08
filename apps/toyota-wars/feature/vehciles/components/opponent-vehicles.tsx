// apps/toyota-wars/feature/vehciles/components/opponent-vehicles.tsx
"use client";

import { useCallback } from "react";
import type { RosterSquad } from "@/lib/squad/squad.roster";
import {
  useCombatHealth,
  useEnemySquadDirectives,
} from "@/store/combat/combat-selectors";
import { useTeamSquadVehicles } from "../../squad/hooks/use-team-squad-vehicles";
import { SquadVehiclesList } from "../../squad/components/squad-vehicles-list";
import {
  directiveForInitialOrder,
  type SquadShared,
} from "../../squad/components/squad-vehicles";

export function OpponentVehicles() {
  const { health, partHealth } = useCombatHealth();
  const enemySquadDirectives = useEnemySquadDirectives();
  const data = useTeamSquadVehicles("enemy");

  const buildShared = useCallback(
    (squad: RosterSquad): SquadShared => ({
      obstacles: data.obstacles,
      bound: data.bound,
      retreatOnDamage: false,
      formationType: squad.formationType,
      formationSpacing: squad.formationSpacing,
      holdFormation: squad.holdFormation,
      fireMode: squad.fireMode,
      directive:
        enemySquadDirectives[squad.id] ??
        directiveForInitialOrder(squad.initialOrder),
      isExplicitOrder: Boolean(enemySquadDirectives[squad.id]),
    }),
    [data.bound, data.obstacles, enemySquadDirectives],
  );

  return (
    <SquadVehiclesList
      squads={data.squads}
      unitsBySquad={data.unitsBySquad}
      health={health}
      partHealth={partHealth}
      buildShared={buildShared}
      useLeader
    />
  );
}
