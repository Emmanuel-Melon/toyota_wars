"use client";

import { useEffect, useRef } from "react";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useCameraModeValue } from "@/store/camera-mode/camera-mode-selectors";
import { usePlayerFrameRefs, usePlayerGates } from "@/store/player/player-selectors";
import { useViewport } from "@/context/viewport-context";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { useGameFrame } from "@/render-loop";
import {
  BACKWARD_KEYS,
  DRIVE_KEYS,
  DRONE_DOWN_KEYS,
  DRONE_UP_KEYS,
  FORWARD_KEYS,
  LEFT_KEYS,
  RIGHT_KEYS,
} from "@/feature/controls/keyboard-bindings";
import { DRONE_ROAM_CONFIG } from "../camera.config";
import { isRoamMode } from "../camera.types";
import { useDroneRoam } from "../drone-roam.context";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useBattle } from "@/store/battle/battle-selectors";
import { projectWorldToScreen } from "@toyota/combat";

const hasAny = (pressed: ReadonlySet<string>, keys: readonly string[]) =>
  keys.some((key) => pressed.has(key));

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function DroneRoamController() {
  const mode = useCameraModeValue();
  const { isTouch } = useViewport();
  const { playerBody: body, playerCommand: command } = usePlayerFrameRefs();
  const { paused, destroyed } = usePlayerGates();
  const arena = useArenaRuntime();
  const { state, input, reset } = useDroneRoam();
  const { phase } = useMissionFlow();
  const controlsLocked = paused || destroyed || phase !== "gameplay";
  const roamActive = isRoamMode(mode);
  const desktopRoam = !isTouch;
  const pressed = useRef(new Set<string>());
  const modeRef = useRef(mode);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    if (!roamActive) {
      pressed.current.clear();
      input.forward = 0;
      input.strafe = 0;
      input.lift = 0;
      return;
    }
    reset({ x: body.position.x, z: body.position.z, heading: body.heading });
    command.current.throttle = 0;
    command.current.steer = 0;
    command.current.desiredHeading = null;
    body.halt();
  }, [body, command, input, reset, roamActive]);

  useEffect(() => {
    if (!desktopRoam) return;
    const keys = new Set<string>([
      ...DRIVE_KEYS,
      ...DRONE_UP_KEYS,
      ...DRONE_DOWN_KEYS,
    ]);
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isRoamMode(modeRef.current) || controlsLocked) return;
      const key = event.key.toLowerCase();
      if (keys.has(key)) {
        event.preventDefault();
        pressed.current.add(key);
      }
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      pressed.current.delete(event.key.toLowerCase());
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      pressed.current.clear();
    };
  }, [controlsLocked, desktopRoam]);

  useEffect(() => {
    if (!roamActive || controlsLocked) return;
    const gl = useThree().gl;
    const handlePointerDown = (event: PointerEvent) => {
      event.preventDefault();
      console.log("Drone roam pointerdown");
    };
    gl.domElement.addEventListener("pointerdown", handlePointerDown);
    return () => gl.domElement.removeEventListener("pointerdown", handlePointerDown);
  }, [roamActive, controlsLocked, useThree]);

  useGameFrame((_, delta) => {
    if (!roamActive || controlsLocked) {
      pressed.current.clear();
      input.forward = 0;
      input.strafe = 0;
      input.lift = 0;
      return;
    }

    if (!desktopRoam) pressed.current.clear();

    const keys = pressed.current;
    const forward = clamp(
      (hasAny(keys, FORWARD_KEYS) ? 1 : 0) -
        (hasAny(keys, BACKWARD_KEYS) ? 1 : 0) +
        input.forward,
      -1,
      1,
    );
    const strafe = clamp(
      (hasAny(keys, RIGHT_KEYS) ? 1 : 0) -
        (hasAny(keys, LEFT_KEYS) ? 1 : 0) +
        input.strafe,
      -1,
      1,
    );
    const lift = clamp(
      (hasAny(keys, DRONE_UP_KEYS) ? 1 : 0) -
        (hasAny(keys, DRONE_DOWN_KEYS) ? 1 : 0) +
        input.lift,
      -1,
      1,
    );

    if (forward !== 0 || strafe !== 0) {
      const sin = Math.sin(state.heading);
      const cos = Math.cos(state.heading);
      const distance = DRONE_ROAM_CONFIG.moveSpeed * delta;
      const limit = Math.max(1, arena.bound - DRONE_ROAM_CONFIG.edgeMargin);
      state.x = clamp(
        state.x + (sin * forward - cos * strafe) * distance,
        -limit,
        limit,
      );
      state.z = clamp(
        state.z + (cos * forward + sin * strafe) * distance,
        -limit,
        limit,
      );
    }

    if (lift !== 0) {
      state.altitude = clamp(
        state.altitude + lift * DRONE_ROAM_CONFIG.altitudeSpeed * delta,
        DRONE_ROAM_CONFIG.minAltitude,
        DRONE_ROAM_CONFIG.maxAltitude,
      );
    }
  }, "input");

  return null;
}
