"use client";

import { useGameFrame } from "@/render-loop";
import type { EnemyTarget } from "@toyota/combat";
import type { Unit } from "@/lib/squad/squad.registry";
import { useCombatStoreApi } from "@/store/combat-store-provider";
import {
  useAllyTargets,
  useEnemies,
  usePlayerTargetRef,
} from "@/store/targets-selectors";
import { useArena } from "@/context/arena-context";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import { useBattle } from "../../../context/battle-context";

function updateTargetPositions(
  targets: EnemyTarget[],
  units: readonly Unit[],
  terrain: TerrainSampler,
) {
  for (const target of targets) {
    const unit = units.find((candidate) => candidate.id === target.id);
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
  const arena = useArena();

  useGameFrame(() => {
    const { controlledUnitId } = combatApi.getState();
    const player = registry.get(controlledUnitId);
    if (player) {
      playerTarget.current.position = [
        player.position.x,
        arena.terrain.getVehicleHeight(player.position.x, player.position.z),
        player.position.z,
      ];
      playerTarget.current.heading = player.body.heading;
    }

    updateTargetPositions(
      enemyTargets,
      registry.byTeam("enemy"),
      arena.terrain,
    );
    updateTargetPositions(
      allyTargets,
      registry.byTeam("ally").filter((unit) => unit.kind !== "player"),
      arena.terrain,
    );
  }, "postSimSync");

  return null;
}
