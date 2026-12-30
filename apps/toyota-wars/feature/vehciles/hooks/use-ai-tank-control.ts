// apps/toyota-wars/feature/vehciles/hooks/use-ai-tank-control.ts
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { type Team, type WreckRegistry } from "@toyota/combat";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import type { useAITankRuntime } from "@/hooks/use-ai-tank-runtime";
import { useDropDirector } from "@/store/battle/battle-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";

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
  const dropDirector = useDropDirector();
  const combatApi = useCombatStoreApi();
  const playerApi = usePlayerStoreApi();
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

  // Route enemy destruction through the dynamic DropDirector instead of guaranteed drops.
  useEffect(() => {
    if (!destroyed || team !== "enemy") return;

    const position = runtime.body.position;
    const groundY = terrain.getHeight(position.x, position.z);

    wrecks.register({
      id: unitId,
      team,
      position: new THREE.Vector3(
        position.x,
        terrain.getVehicleHeight(position.x, position.z),
        position.z,
      ),
      loot: null,
    });

    const playerState = playerApi.getState();
    const combatState = combatApi.getState();
    const playerHp =
      combatState.health[combatState.controlledUnitId] ??
      playerState.playerMaxHealth;
    const hpRatio = Math.max(
      0,
      Math.min(1, playerHp / Math.max(1, playerState.playerMaxHealth)),
    );
    const totalAmmo =
      playerState.playerAmmo.current + playerState.reserveAmmo.current;
    const ammoRatio = Math.max(0, Math.min(1, totalAmmo / 400));
    const unitMeta = combatState.units.find((u) => u.id === unitId);
    const isLightTarget = unitMeta?.template === "light";

    dropDirector.onEnemyKill(
      position.x,
      groundY,
      position.z,
      { hpRatio, ammoRatio, isLightTarget },
      playerState.playerMaxHealth,
      performance.now() / 1000,
    );
  }, [
    combatApi,
    destroyed,
    dropDirector,
    playerApi,
    runtime.body,
    team,
    terrain,
    unitId,
    wrecks,
  ]);

  return {
    bodyGroupRef,
    registryPosition,
    bodyAdapter: bodyAdapter.current,
  };
}
