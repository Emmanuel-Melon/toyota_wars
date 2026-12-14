"use client";

import { useCallback, useRef, type RefObject } from "react";
import { useGameFrame } from "@/render-loop";
import type * as THREE from "three";
import { useRegisterUnit } from "@/store/battle/battle-store-provider";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import {
  usePlayerBody,
  usePlayerIdentity,
  usePlayerVitals,
} from "@/store/player/player-selectors";
import { COMBAT_CONFIG } from "@toyota/combat";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import { MOVEMENT_CONFIG } from "@/lib/movement/movement.config";
import {
  groundVehicle,
  type ChassisPose,
} from "@/lib/vehicles/vehicle.grounding";
import { updateVehicleMotion } from "@/lib/vehicles/vehicle.motion";

export function PlayerUnit() {
  const body = usePlayerBody();
  const { playerLoadout } = usePlayerIdentity();
  const { destroyed } = usePlayerVitals();
  const controlledUnitId = useCombatStore((state) => state.controlledUnitId);
  const nudge = useCallback(
    (dx: number, dz: number) => body.nudge(dx, dz),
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
    },
    !destroyed && controlledUnitId !== COMBAT_CONFIG.PLAYER_ID,
  );
  return null;
}

/** Copies the canonical player body onto the render group. */
export function PlayerPresenter({
  vehicleRef,
}: {
  vehicleRef: RefObject<THREE.Group | null>;
}) {
  const playerStoreApi = usePlayerStoreApi();
  const arena = useArenaRuntime();
  const pose = useRef<ChassisPose>({ pitch: 0, roll: 0 });
  const previousHeading = useRef(playerStoreApi.getState().playerBody.heading);

  useGameFrame((_, delta) => {
    const group = vehicleRef.current;
    if (!group) return;
    const { playerBody: body, playerMotion: motionRef } =
      playerStoreApi.getState();
    updateVehicleMotion(motionRef.current, previousHeading, body, delta);
    groundVehicle(
      group,
      body.position,
      body.heading,
      pose.current,
      delta,
      arena.terrain,
    );
  }, "presentation");

  return null;
}
