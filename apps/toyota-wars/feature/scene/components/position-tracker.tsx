"use client";

import { useGameFrame } from "@/render-loop";
import type { EnemyTarget } from "@toyota/combat";
import type { Unit } from "@/lib/squad/squad.registry";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import {
  useAllyTargets,
  useEnemies,
  usePlayerTargetRef,
} from "@/store/targets/targets-selectors";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import { useBattle } from "@/store/battle/battle-selectors";

function updateTargetPositions(
  targets: EnemyTarget[],
  units: readonly Unit[],
  terrain: TerrainSampler,
  include: (unit: Unit) => boolean = () => true,
) {
  for (const target of targets) {
    const unit = units.find(
      (candidate) => candidate.id === target.id && include(candidate),
    );
    if (!unit) continue;

    target.position[0] = unit.position.x;
    target.position[1] = terrain.getVehicleHeight(
      unit.position.x,
      unit.position.z,
    );
    target.position[2] = unit.position.z;
    target.heading = unit.body.heading;
  }
}

export function PositionTracker() {
  const playerTarget = usePlayerTargetRef();
  const enemyTargets = useEnemies();
  const allyTargets = useAllyTargets();
  const { registry } = useBattle();
  const combatApi = useCombatStoreApi();
  const arena = useArenaRuntime();

  useGameFrame(() => {
    const { controlledUnitId } = combatApi.getState();
    const player = registry.get(controlledUnitId);
    if (player) {
      const playerPosition = playerTarget.current.position;
      playerPosition[0] = player.position.x;
      playerPosition[1] = arena.terrain.getVehicleHeight(
        player.position.x,
        player.position.z,
      );
      playerPosition[2] = player.position.z;
      playerTarget.current.heading = player.body.heading;
    }

    updateTargetPositions(
      enemyTargets,
      registry.byTeam("enemy"),
      arena.terrain,
    );
    updateTargetPositions(
      allyTargets,
      registry.byTeam("ally"),
      arena.terrain,
      (unit) => unit.kind !== "player",
    );
  }, "postSimSync");

  return null;
}
