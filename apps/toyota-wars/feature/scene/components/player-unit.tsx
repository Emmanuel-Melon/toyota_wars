"use client";

import { useCallback, type RefObject } from "react";
import { useGameFrame } from "@/render-loop";
import type * as THREE from "three";
import { useRegisterUnit } from "@/store/battle/battle-store-provider";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import {
  usePlayerBody,
  usePlayerIdentity,
  usePlayerVitals,
} from "@/store/player/player-selectors";
import { COMBAT_CONFIG } from "@toyota/combat";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import { MOVEMENT_CONFIG } from "@/lib/movement/movement.config";
import { syncRaycastVehicleMotion } from "@/lib/vehicles/vehicle.motion";
import {
  resetSpeedSenseState,
  updateSpeedSense,
} from "@/lib/vehicles/speed-sense";

export function PlayerUnit() {
  const body = usePlayerBody();
  const { playerLoadout } = usePlayerIdentity();
  const { destroyed } = usePlayerVitals();
  const controlledUnitId = useCombatStore((state) => state.controlledUnitId);
  const nudge = useCallback(
    (dx: number, dz: number) => body.nudge(dx, dz),
    [body],
  );
  const applyImpulseXZ = useCallback(
    (dvx: number, dvz: number) => body.applyImpulseXZ(dvx, dvz),
    [body],
  );
  useRegisterUnit(
    {
      id: COMBAT_CONFIG.PLAYER_ID,
      team: "ally",
      kind: "player",
      radius: MOVEMENT_CONFIG.body.radius,
      ai: false,
      loadout: playerLoadout,
      body,
      nudge,
      applyImpulseXZ,
    },
    !destroyed && controlledUnitId === COMBAT_CONFIG.PLAYER_ID,
  );
  useRegisterUnit(
    {
      id: controlledUnitId,
      team: "ally",
      kind: "tank",
      radius: MOVEMENT_CONFIG.body.radius,
      ai: false,
      loadout: playerLoadout,
      body,
      nudge,
      applyImpulseXZ,
    },
    !destroyed && controlledUnitId !== COMBAT_CONFIG.PLAYER_ID,
  );
  return null;
}

/** Copies the canonical player 6-DOF raycast body pose & wheel telemetry onto the render group. */
export function PlayerPresenter({
  vehicleRef,
}: {
  vehicleRef: RefObject<THREE.Group | null>;
}) {
  const playerStoreApi = usePlayerStoreApi();

  // Compute normalized speedRatio & windFactor once per frame before vfx & camera phases.
  useGameFrame((_, delta) => {
    const {
      playerBody: body,
      speedSenseRef,
      paused,
      vehicleHalted,
    } = playerStoreApi.getState();
    if (paused || vehicleHalted) {
      resetSpeedSenseState(speedSenseRef.current);
      return;
    }
    updateSpeedSense(speedSenseRef.current, body.speed, body.maxSpeed, delta);
  }, "postSimSync");

  useGameFrame(() => {
    const group = vehicleRef.current;
    if (!group) return;
    const { playerBody: body, playerMotion: motionRef } =
      playerStoreApi.getState();

    group.position.copy(body.position);
    group.quaternion.copy(body.quaternion);
    syncRaycastVehicleMotion(motionRef.current, body);
  }, "presentation");

  return null;
}
