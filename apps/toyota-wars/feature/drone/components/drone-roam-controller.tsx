"use client";

import { useCallback, useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useBattle } from "@/store/battle/battle-selectors";
import {
  useCameraModeActions,
  useCameraModeValue,
} from "@/store/camera-mode/camera-mode-selectors";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import { useAutoReconMarked } from "@/store/combat/combat-selectors";
import { useDroneSignal } from "@/store/drone-signal/drone-signal-store";
import { useMission } from "@/store/missions/mission-selectors";
import {
  usePlayerFrameRefs,
  usePlayerGates,
} from "@/store/player/player-selectors";
import { useTutorialSquadGates } from "@/store/tutorial/tutorial-gates-selectors";
import { useViewport } from "@/context/viewport-context";
import {
  useMissionFlow,
  useMissionFlowRunner,
} from "@/feature/mission-flow/mission-flow.context";
import { FIRE_DESIGNATION_GROUP } from "@/lib/squad/squad.types";
import type { UnitRegistry } from "@/lib/squad/squad.registry";
import type { MissionZone } from "@toyota/missions";
import { transmitRadio } from "@/lib/radio/radio.store";
import {
  droneCommandTransmission,
  droneCoordinatesReceivedTransmission,
  droneMarkTransmission,
} from "@/feature/radio/radio-copy";
import { useGameFrame } from "@/render-loop";
import {
  BACKWARD_KEYS,
  DRIVE_KEYS,
  DRONE_DOWN_KEYS,
  DRONE_MARK_KEY,
  DRONE_ROTATE_KEY,
  DRONE_TYPE63_KEY,
  DRONE_UP_KEYS,
  FORWARD_KEYS,
  LEFT_KEYS,
  RIGHT_KEYS,
} from "@/feature/controls/keyboard-bindings";
import { DRONE_ROAM_CONFIG, DRONE_SIGNAL_CONFIG } from "../drone.config";
import { isRoamMode } from "../drone.types";
import { resolveDroneCommand, type DroneCommandIntent } from "../drone-command";
import { useDroneRoam } from "./drone-roam.context";
import { useDroneFlightSound } from "@/feature/audio/use-drone-flight-sound";

const hasAny = (pressed: ReadonlySet<string>, keys: readonly string[]) =>
  keys.some((key) => pressed.has(key));

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function computeSpatialJamLevel(
  registry: UnitRegistry,
  getHealth: (id: string) => number,
  zones: readonly MissionZone[] | undefined,
  x: number,
  z: number,
): number {
  let level = 0;
  const jammerModelIds: readonly string[] = DRONE_SIGNAL_CONFIG.jammerModelIds;

  for (const unit of registry.byTeam("enemy")) {
    const model = unit.loadout?.model;
    if (!model || !jammerModelIds.includes(model)) continue;
    if (getHealth(unit.id) <= 0) continue;
    const dx = unit.position.x - x;
    const dz = unit.position.z - z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    level = Math.max(
      level,
      clamp(1 - dist / DRONE_SIGNAL_CONFIG.jammerRadius, 0, 1),
    );
  }

  for (const zone of zones ?? []) {
    if (zone.jamming === undefined) continue;
    const dx = zone.position.x - x;
    const dz = zone.position.z - z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist >= zone.radius) continue;
    level = Math.max(level, zone.jamming * (1 - dist / zone.radius));
  }

  return level;
}

export function DroneRoamController() {
  const { camera, size, gl } = useThree();
  const { registry } = useBattle();
  const mode = useCameraModeValue();
  const { setMode } = useCameraModeActions();
  const { isTouch } = useViewport();
  const { playerBody: body, playerCommand: command } = usePlayerFrameRefs();
  const { paused, destroyed } = usePlayerGates();
  const arena = useArenaRuntime();
  const issueAllyMove = useCombatStore((store) => store.issueAllyMove);
  const issueAllyAttack = useCombatStore((store) => store.issueAllyAttack);
  const designateFire = useCombatStore((store) => store.designateFire);
  const getHealth = useCombatStore((store) => store.getHealth);
  const addReconMark = useCombatStore((store) => store.addReconMark);
  const autoReconMarked = useAutoReconMarked();
  const { canCommand, reportCommand } = useTutorialSquadGates();
  const { state, input, reset, rotate, commandRequest, clearCommandRequest } =
    useDroneRoam();
  const flow = useMissionFlow();
  const flowRunner = useMissionFlowRunner();
  const { phase } = flow;
  const { mission } = useMission();
  const controlsLocked = paused || destroyed || phase !== "gameplay";
  const roamActive = isRoamMode(mode);
  const desktopRoam = !isTouch;
  const pressed = useRef(new Set<string>());
  const modeRef = useRef(mode);
  const jamUpdateRef = useRef(0);
  useDroneFlightSound();

  useEffect(() => {
    return () => {
      const signal = useDroneSignal.getState();
      if (signal.spatialJam !== 0) signal.setSpatialJam(0);
    };
  }, []);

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

  const executeCommand = useCallback(
    (intent: DroneCommandIntent, screenX: number, screenY: number) => {
      if (!roamActive || controlsLocked) return;
      if (
        useDroneSignal.getState().jammingLevel >=
        DRONE_SIGNAL_CONFIG.lostThreshold
      ) {
        return;
      }
      if (intent !== "mark" && !canCommand) return;

      const enemies = registry
        .byTeam("enemy")
        .filter((unit) => unit.kind === "tank" && getHealth(unit.id) > 0)
        .map((unit) => ({ id: unit.id, position: unit.position }));

      const resolved = resolveDroneCommand({
        camera,
        width: size.width,
        height: size.height,
        screenX,
        screenY,
        intent,
        enemies,
        terrain: arena.terrain,
        bound: arena.bound,
      });
      if (!resolved) return;

      if (intent === "mark") {
        if (autoReconMarked) return;

        const task = flowRunner.getSnapshot().task;
        if (task && !task.completed && task.kind === "drone-recon-confirm") {
          const isFirstContact = mission?.id === "first-contact";
          const inRadius = (() => {
            if (!task.target) return isFirstContact;
            const radius = task.radius ?? 120;
            const dx = resolved.point.x - task.target.x;
            const dz = resolved.point.z - task.target.z;
            return dx * dx + dz * dz <= radius * radius;
          })();

          if (isFirstContact || inRadius) {
            addReconMark(resolved.point);
            transmitRadio(droneMarkTransmission(resolved.point));
            transmitRadio(droneCoordinatesReceivedTransmission(resolved.point));
            if (isFirstContact) setMode("chase");
            flowRunner.completeTask(task.id);
            const next = flowRunner.getSnapshot().task;
            if (next?.kind === "exit-drone" && !next.completed) {
              flowRunner.completeTask(next.id);
            }
            return;
          }
        }

        addReconMark(resolved.point);
        transmitRadio(droneMarkTransmission(resolved.point));
        return;
      }

      if (intent === "type63") {
        designateFire(
          FIRE_DESIGNATION_GROUP.TYPE63,
          resolved.point,
          resolved.kind === "target" ? resolved.targetId : undefined,
        );
      } else if (resolved.kind === "target") {
        issueAllyAttack(resolved.targetId, resolved.point);
      } else {
        issueAllyMove(resolved.point);
      }
      reportCommand();

      const grid = `GRID ${Math.round(resolved.point.x)}, ${Math.round(resolved.point.z)}`;
      const target =
        resolved.kind === "target" ? `TARGET ${resolved.targetId}` : grid;
      transmitRadio(
        droneCommandTransmission({
          kind:
            intent === "type63"
              ? "T63 FIRE"
              : resolved.kind === "target"
                ? "ATTACK"
                : "MOVE",
          detail: intent === "type63" ? `FIRE MISSION ${target}` : target,
        }),
      );

      const task = flowRunner.getSnapshot().task;
      if (
        task &&
        !task.completed &&
        task.kind === "drone-recon-confirm" &&
        task.target
      ) {
        const radius = task.radius ?? 120;
        const dx = resolved.point.x - task.target.x;
        const dz = resolved.point.z - task.target.z;
        if (dx * dx + dz * dz <= radius * radius) {
          transmitRadio(droneMarkTransmission(resolved.point));
          transmitRadio(droneCoordinatesReceivedTransmission(resolved.point));
          flowRunner.completeTask(task.id);
        }
      }
    },
    [
      addReconMark,
      arena.bound,
      arena.terrain,
      autoReconMarked,
      camera,
      canCommand,
      controlsLocked,
      designateFire,
      flowRunner,
      getHealth,
      issueAllyAttack,
      issueAllyMove,
      mission?.id,
      registry,
      reportCommand,
      roamActive,
      setMode,
      size.height,
      size.width,
    ],
  );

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
        return;
      }
      if (key === DRONE_ROTATE_KEY && !event.repeat) {
        event.preventDefault();
        rotate(1);
        return;
      }
      if (key === DRONE_MARK_KEY && !event.repeat) {
        event.preventDefault();
        executeCommand("mark", size.width / 2, size.height / 2);
        return;
      }
      if (key === DRONE_TYPE63_KEY && !event.repeat) {
        event.preventDefault();
        executeCommand("type63", size.width / 2, size.height / 2);
        return;
      }
      if (event.code === "Space" && !event.repeat) {
        event.preventDefault();
        executeCommand("auto", size.width / 2, size.height / 2);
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
  }, [
    controlsLocked,
    desktopRoam,
    executeCommand,
    rotate,
    size.height,
    size.width,
  ]);

  useEffect(() => {
    if (!roamActive || controlsLocked) return;
    const canvas = gl.domElement;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      event.preventDefault();
      executeCommand(
        "auto",
        event.clientX - rect.left,
        event.clientY - rect.top,
      );
    };

    canvas.addEventListener("pointerdown", handlePointerDown);
    return () => canvas.removeEventListener("pointerdown", handlePointerDown);
  }, [controlsLocked, executeCommand, gl, roamActive]);

  useEffect(() => {
    if (!commandRequest) return;
    if (!roamActive || controlsLocked) {
      clearCommandRequest();
      return;
    }

    executeCommand(commandRequest.kind, size.width / 2, size.height / 2);
    clearCommandRequest();
  }, [
    clearCommandRequest,
    commandRequest,
    controlsLocked,
    executeCommand,
    roamActive,
    size.height,
    size.width,
  ]);

  useGameFrame((_, delta) => {
    if (!roamActive) {
      pressed.current.clear();
      input.forward = 0;
      input.strafe = 0;
      input.lift = 0;
      const signal = useDroneSignal.getState();
      if (signal.spatialJam !== 0) signal.setSpatialJam(0);
      return;
    }

    jamUpdateRef.current += delta;
    if (jamUpdateRef.current >= 1 / DRONE_SIGNAL_CONFIG.updateHz) {
      jamUpdateRef.current = 0;
      useDroneSignal
        .getState()
        .setSpatialJam(
          computeSpatialJamLevel(
            registry,
            getHealth,
            mission?.zones,
            state.x,
            state.z,
          ),
        );
    }

    if (controlsLocked) {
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
