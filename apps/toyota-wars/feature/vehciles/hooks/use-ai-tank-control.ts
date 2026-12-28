// apps/toyota-wars/feature/vehciles/hooks/use-ai-tank-control.ts
import { useEffect, useRef } from "react";
import * as THREE from "three";
import {
  COMBAT_CONFIG,
  WRECK_LOOT,
  type Team,
  type WreckRegistry,
} from "@toyota/combat";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import type { useAITankRuntime } from "@/hooks/use-ai-tank-runtime";

type AITankRuntime = ReturnType<typeof useAITankRuntime>;

type UseAITankControlParams = {
  unitId: string;
  team: Team;
  destroyed: boolean;
  initialPosition: readonly [number, number];
  runtime: AITankRuntime;
  terrain: TerrainSampler;
  wrecks: WreckRegistry;
};

export function useAITankControl({
  unitId,
  team,
  destroyed,
  initialPosition,
  runtime,
  terrain,
  wrecks,
}: UseAITankControlParams) {
  const bodyGroupRef = useRef<THREE.Group>(null);
  const registryPosition = useRef(
    new THREE.Vector3(initialPosition[0], 0, initialPosition[1]),
  );

  const bodyAdapter = useRef({
    get position() {
      return registryPosition.current;
    },
    get heading() {
      return runtime.body.heading;
    },
    get speed() {
      return runtime.body.speed;
    },
    step: () => {},
    nudge: (dx: number, dz: number) => {
      runtime.body.nudge(dx, dz);
      registryPosition.current.copy(runtime.body.position);
      bodyGroupRef.current?.position.set(
        runtime.body.position.x,
        runtime.body.position.y,
        runtime.body.position.z,
      );
    },
    reset: (pos: THREE.Vector3) => {
      bodyGroupRef.current?.position.set(pos.x, pos.y, pos.z);
      registryPosition.current.copy(pos);
      runtime.body.reset(pos, 0);
    },
  });

  // Handle Wreck Registration on Destruction
  useEffect(() => {
    if (!destroyed || team !== "enemy") return;

    const position = runtime.body.position;
    const type =
      Math.random() < COMBAT_CONFIG.WRECK_LOOT_AMMO_CHANCE
        ? WRECK_LOOT.AMMO
        : WRECK_LOOT.HEALTH;

    wrecks.register({
      id: unitId,
      team,
      position: new THREE.Vector3(
        position.x,
        terrain.getVehicleHeight(position.x, position.z),
        position.z,
      ),
      loot: {
        type,
        amount:
          type === WRECK_LOOT.AMMO
            ? COMBAT_CONFIG.WRECK_AMMO_REFILL
            : COMBAT_CONFIG.WRECK_HEALTH_REFILL,
      },
    });
  }, [destroyed, team, unitId, wrecks, runtime.body, terrain]);

  return {
    bodyGroupRef,
    registryPosition,
    bodyAdapter: bodyAdapter.current,
  };
}
