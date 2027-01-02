// apps/toyota-wars/feature/vehciles/hooks/use-ai-tank-control.ts
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { type Team, type WreckRegistry } from "@toyota/combat";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import type { useAITankRuntime } from "@/hooks/use-ai-tank-runtime";
import { useDropDirector } from "@/store/battle/battle-selectors";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { getWreckProfile } from "@/lib/vehicles/wreck-profile";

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
  const arena = useArenaRuntime();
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
    get linearVelocity() {
      return runtime.body.linearVelocity;
    },
    step: () => {},
    nudge: (dx: number, dz: number) => {
      runtime.body.nudge(dx, dz);
      registryPosition.current.copy(runtime.body.position);
      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.copy(runtime.body.position);
        bodyGroupRef.current.quaternion.copy(runtime.body.quaternion);
      }
    },
    applyImpulseXZ: (dvx: number, dvz: number) => {
      runtime.body.applyImpulseXZ(dvx, dvz);
    },
    reset: (pos: THREE.Vector3) => {
      runtime.body.reset(pos, 0);
      registryPosition.current.copy(runtime.body.position);
      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.copy(runtime.body.position);
        bodyGroupRef.current.quaternion.copy(runtime.body.quaternion);
      }
    },
  });

  // Route enemy destruction through the dynamic DropDirector instead of guaranteed drops.
  useEffect(() => {
    if (!destroyed || team !== "enemy") return;

    const position = runtime.body.position;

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
    const totalAmmoCap = Math.max(
      1,
      playerState.playerWeapon.ammo.magSize +
        playerState.playerWeapon.ammo.reserveCapacity,
    );
    const ammoRatio = Math.max(0, Math.min(1, totalAmmo / totalAmmoCap));
    const unitMeta = combatState.units.find((u) => u.id === unitId);
    const isLightTarget = unitMeta?.template === "light";

    // Offset salvage drops to the clear side of the burning wreck (away from
    // flames, rollover side, or blown-off weapon) so the player can scoop them
    // cleanly without driving through the fire.
    const profile = getWreckProfile(unitId);
    const heading = runtime.body.heading;
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    const fwdX = Math.sin(heading);
    const fwdZ = Math.cos(heading);
    const sideDist = profile.salvageSide * profile.salvageOffsetMeters;
    const fwdDist = profile.salvageForwardMeters;
    const maxCoord = Math.max(20, arena.bound - 8);
    const dropX = THREE.MathUtils.clamp(
      position.x + rightX * sideDist + fwdX * fwdDist,
      -maxCoord,
      maxCoord,
    );
    const dropZ = THREE.MathUtils.clamp(
      position.z + rightZ * sideDist + fwdZ * fwdDist,
      -maxCoord,
      maxCoord,
    );
    const dropY = terrain.getHeight(dropX, dropZ);

    dropDirector.onEnemyKill(
      dropX,
      dropY,
      dropZ,
      { hpRatio, ammoRatio, isLightTarget },
      playerState.playerMaxHealth,
      performance.now() / 1000,
    );
  }, [
    arena.bound,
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
