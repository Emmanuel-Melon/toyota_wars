"use client";

import { useEffect, useRef } from "react";
import { useGameFrame } from "@/render-loop";
import * as THREE from "three";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { useViewport } from "@/context/viewport-context";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { useCameraModeValue } from "@/store/camera-mode/camera-mode-selectors";
import { dampAngle } from "@toyota/combat";
import {
  MOBILE_CAMERA_LOOK_CONFIG,
  PLAYER_CAMERA_CONFIG,
} from "../camera.config";
import { useCameraLook } from "../camera-look.context";
import {
  computeCameraFov,
  computeCameraPosition,
  computeCameraTarget,
  computeDroneRoamFov,
  computeDroneRoamPosition,
  computeDroneRoamTarget,
} from "../camera.pose";
import { type CameraPoseInput } from "../camera.types";
import { useDroneRoam } from "../../drone/components/drone-roam.context";
import { isDroneMode } from "@/feature/drone/drone.types";
import { getFailureState } from "@/lib/game/failure-sequence";
import { SPEED_SENSE_CONFIG } from "@/lib/vehicles/speed-sense";
import {
  resetCameraHitPunch,
  stepCameraHitPunch,
  type CameraPunchOffset,
} from "../camera-punch";

const DEATH_ORBIT_SPEED_RAD_S = 0.25;

export function usePlayerCamera() {
  const playerApi = usePlayerStoreApi();
  const arena = useArenaRuntime();
  const mode = useCameraModeValue();
  const { isPortrait, isMobile, isTouch } = useViewport();
  const cameraLook = useCameraLook();
  const { state: roamState } = useDroneRoam();
  const { camera: flowCamera, cameraEpoch } = useMissionFlow();

  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const pose = useRef<CameraPoseInput>({
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    visionPenalty: 0,
  });
  const desiredPosition = useRef(new THREE.Vector3());
  const desiredTarget = useRef(new THREE.Vector3());
  const target = useRef(new THREE.Vector3());
  const initialized = useRef(false);
  const handoffPending = useRef(false);
  const currentLook = useRef({ yaw: 0, pitch: 0 });
  const idleTime = useRef(0);
  const lastRevision = useRef(-1);
  const lastFlowEpoch = useRef(cameraEpoch);
  const lookDirection = useRef(new THREE.Vector3());
  const shakeElapsedRef = useRef(0);
  const hitPunchRef = useRef<CameraPunchOffset>({ pitch: 0, roll: 0 });
  const deathOrbit = useRef({
    active: false,
    angle: 0,
    radius: 14,
    height: 6,
    targetRadius: 24,
    targetHeight: 11,
  });

  useEffect(() => {
    initialized.current = false;
    handoffPending.current = false;
    resetCameraHitPunch();
  }, [arena]);

  useEffect(() => {
    if (lastFlowEpoch.current === cameraEpoch) return;
    lastFlowEpoch.current = cameraEpoch;
    // Defer handoff until the player camera resumes so we can blend from the
    // cutscene's final pose instead of snapping.
    handoffPending.current = true;
  }, [cameraEpoch]);

  useGameFrame((_, delta) => {
    const camera = cameraRef.current;
    if (!camera || flowCamera === "scripted") return;

    // ── 0. Death / Mission-Failed slow-orbit camera rig (uses rawDelta) ─
    const failure = getFailureState();
    if (failure.active) {
      const focus = failure.focusPosition;
      const orbit = deathOrbit.current;
      if (!orbit.active) {
        const dx = camera.position.x - focus.x;
        const dz = camera.position.z - focus.z;
        const initialRadius = Math.max(9, Math.min(26, Math.hypot(dx, dz)));
        const initialHeight = Math.max(
          4.0,
          Math.min(14, camera.position.y - focus.y),
        );
        orbit.angle = Math.hypot(dx, dz) > 0.25 ? Math.atan2(dx, dz) : 0;
        orbit.radius = initialRadius;
        orbit.height = initialHeight;
        orbit.targetRadius = Math.min(30, initialRadius + 10);
        orbit.targetHeight = Math.min(14.5, initialHeight + 4.8);
        orbit.active = true;
      }

      orbit.angle += DEATH_ORBIT_SPEED_RAD_S * delta;
      const pullAlpha = 1 - Math.exp(-0.55 * delta);
      const liftAlpha = 1 - Math.exp(-0.45 * delta);
      orbit.radius = THREE.MathUtils.lerp(
        orbit.radius,
        orbit.targetRadius,
        pullAlpha,
      );
      orbit.height = THREE.MathUtils.lerp(
        orbit.height,
        orbit.targetHeight,
        liftAlpha,
      );

      const camX = focus.x + Math.sin(orbit.angle) * orbit.radius;
      const camZ = focus.z + Math.cos(orbit.angle) * orbit.radius;
      const terrainY = arena.terrain.getHeight(camX, camZ);
      const camY = Math.max(terrainY + 2.2, focus.y + orbit.height);

      camera.position.set(camX, camY, camZ);
      camera.lookAt(focus.x, focus.y + 1.0, focus.z);
      return;
    }

    if (deathOrbit.current.active) {
      deathOrbit.current.active = false;
      initialized.current = false;
      handoffPending.current = false;
    }

    const {
      playerBody: body,
      playerDamageEffects,
      playerCommand,
      speedSenseRef,
      aimMode,
      paused,
      destroyed,
    } = playerApi.getState();

    // ── 1. Refresh pose input ─────────────────────────────────────────
    const currentPose = pose.current;
    currentPose.x = body.position.x;
    currentPose.y = body.position.y;
    currentPose.z = body.position.z;
    currentPose.heading = body.heading;
    currentPose.visionPenalty = playerDamageEffects.visionPenalty;
    currentPose.portrait = isPortrait;

    const revision = cameraLook.getRevision();
    if (revision !== lastRevision.current) {
      lastRevision.current = revision;
      currentLook.current.yaw = 0;
      currentLook.current.pitch = 0;
      idleTime.current = 0;
      // Don't snap here; let damping settle to the new desired framing.
    }

    const freeLookActive =
      isMobile &&
      isTouch &&
      mode === "chase" &&
      aimMode === "auto" &&
      !paused &&
      !destroyed;

    if (freeLookActive) {
      if (cameraLook.isDragging()) {
        idleTime.current = 0;
      } else {
        idleTime.current += delta;
        const lookTarget = cameraLook.getTarget();
        if (
          idleTime.current >= MOBILE_CAMERA_LOOK_CONFIG.recenterDelay &&
          body.speed > MOBILE_CAMERA_LOOK_CONFIG.forwardSpeed &&
          playerCommand.current.throttle >
            MOBILE_CAMERA_LOOK_CONFIG.forwardThrottle
        ) {
          cameraLook.setTarget(
            dampAngle(
              lookTarget.yaw,
              0,
              MOBILE_CAMERA_LOOK_CONFIG.recenterYawDamping,
              delta,
            ),
            THREE.MathUtils.damp(
              lookTarget.pitch,
              0,
              MOBILE_CAMERA_LOOK_CONFIG.recenterPitchDamping,
              delta,
            ),
          );
        }
      }

      const lookTarget = cameraLook.getTarget();
      currentLook.current.yaw = dampAngle(
        currentLook.current.yaw,
        lookTarget.yaw,
        MOBILE_CAMERA_LOOK_CONFIG.yawDamping,
        delta,
      );
      currentLook.current.pitch = THREE.MathUtils.damp(
        currentLook.current.pitch,
        lookTarget.pitch,
        MOBILE_CAMERA_LOOK_CONFIG.pitchDamping,
        delta,
      );
      currentLook.current.pitch = Math.min(
        MOBILE_CAMERA_LOOK_CONFIG.maxPitch,
        Math.max(MOBILE_CAMERA_LOOK_CONFIG.minPitch, currentLook.current.pitch),
      );
      currentPose.yawOffset = currentLook.current.yaw;
      currentPose.pitchOffset = currentLook.current.pitch;
    } else {
      currentLook.current.yaw = 0;
      currentLook.current.pitch = 0;
      idleTime.current = 0;
      currentPose.yawOffset = 0;
      currentPose.pitchOffset = 0;
    }

    // ── 2. Compute desired pose (mode-dependent) ──────────────────────
    if (isDroneMode(mode)) {
      computeDroneRoamPosition(
        roamState,
        arena.terrain,
        desiredPosition.current,
      );
      computeDroneRoamTarget(roamState, arena.terrain, desiredTarget.current);
    } else {
      computeCameraPosition(
        currentPose,
        arena.terrain,
        desiredPosition.current,
      );
      computeCameraTarget(currentPose, desiredTarget.current);
    }

    // ── 3. Damp camera toward desired pose ────────────────────────────
    // First frame snaps (avoids lerping from origin). Cutscene handoff seeds
    // from the current camera so the scripted end pose blends into chase.
    if (!initialized.current) {
      camera.position.copy(desiredPosition.current);
      target.current.copy(desiredTarget.current);
      initialized.current = true;
      handoffPending.current = false;
    } else {
      if (handoffPending.current) {
        camera.getWorldDirection(lookDirection.current);
        target.current
          .copy(camera.position)
          .addScaledVector(lookDirection.current, 10);
        handoffPending.current = false;
      }
      camera.position.lerp(
        desiredPosition.current,
        1 - Math.exp(-PLAYER_CAMERA_CONFIG.positionDamping * delta),
      );
      target.current.lerp(
        desiredTarget.current,
        1 - Math.exp(-PLAYER_CAMERA_CONFIG.targetDamping * delta),
      );
    }

    // ── 4. Dynamic FOV — widens procedurally above 82 km/h ───────────
    const speedSense = speedSenseRef.current;
    const isDrone = isDroneMode(mode);
    let targetFov: number;
    if (isDrone) {
      targetFov = computeDroneRoamFov();
    } else {
      const baseFov = computeCameraFov(currentPose.visionPenalty, isPortrait);
      const fovBoost =
        PLAYER_CAMERA_CONFIG.maxSpeedFov - PLAYER_CAMERA_CONFIG.fov;
      targetFov = THREE.MathUtils.lerp(
        baseFov,
        baseFov + fovBoost,
        speedSense.windFactor,
      );
    }

    const prevFov = camera.fov;
    const nextFov = THREE.MathUtils.lerp(
      prevFov,
      targetFov,
      1 - Math.exp(-PLAYER_CAMERA_CONFIG.fovDamping * delta),
    );
    if (Math.abs(nextFov - prevFov) > 0.01) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }

    camera.lookAt(target.current);

    // ── 5. High-speed micro-shake + damped impact camera punch ────────
    if (!isDrone && !paused && !destroyed) {
      let pitchKick = 0;
      let rollKick = 0;

      if (speedSense.windFactor > 0.001) {
        shakeElapsedRef.current += delta;
        const t = shakeElapsedRef.current;
        const shakeAmp =
          speedSense.windFactor * SPEED_SENSE_CONFIG.microShake.amplitude;
        pitchKick +=
          Math.sin(t * SPEED_SENSE_CONFIG.microShake.pitchFreq) * shakeAmp;
        rollKick +=
          Math.cos(t * SPEED_SENSE_CONFIG.microShake.rollFreq) * shakeAmp;
      }

      const punch = stepCameraHitPunch(delta, hitPunchRef.current);
      pitchKick += punch.pitch;
      rollKick += punch.roll;

      if (Math.abs(pitchKick) > 1e-6) camera.rotateX(pitchKick);
      if (Math.abs(rollKick) > 1e-6) camera.rotateZ(rollKick);
    }
  }, "camera");

  return cameraRef;
}
