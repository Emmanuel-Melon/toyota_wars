// apps/toyota-wars/feature/effects/components/speed-wind-streaks.fx.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useGameFrame } from "@/render-loop";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { useCameraModeValue } from "@/store/camera-mode/camera-mode-selectors";
import { isDroneMode } from "@/feature/drone/drone.types";
import { SPEED_SENSE_CONFIG } from "@/lib/vehicles/speed-sense";

type StreakSlot = {
  x: number;
  y: number;
  z: number;
  speedJitter: number;
  lengthJitter: number;
};

let cachedStreakTexture: THREE.CanvasTexture | null = null;

function getWindStreakTexture(): THREE.CanvasTexture {
  if (cachedStreakTexture) return cachedStreakTexture;
  const width = 32;
  const height = 128;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, width, height);

  // Soft longitudinal taper (0 -> bright core -> 0)
  const vGrad = ctx.createLinearGradient(0, 0, 0, height);
  vGrad.addColorStop(0.0, "rgba(255,255,255,0)");
  vGrad.addColorStop(0.22, "rgba(255,255,255,0.85)");
  vGrad.addColorStop(0.5, "rgba(255,255,255,1)");
  vGrad.addColorStop(0.78, "rgba(255,255,255,0.85)");
  vGrad.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, width, height);

  // Soft lateral edge feather so streaks never show hard quad edges
  ctx.globalCompositeOperation = "destination-in";
  const hGrad = ctx.createLinearGradient(0, 0, width, 0);
  hGrad.addColorStop(0.0, "rgba(255,255,255,0)");
  hGrad.addColorStop(0.35, "rgba(255,255,255,1)");
  hGrad.addColorStop(0.65, "rgba(255,255,255,1)");
  hGrad.addColorStop(1.0, "rgba(255,255,255,0)");
  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";

  cachedStreakTexture = new THREE.CanvasTexture(canvas);
  cachedStreakTexture.colorSpace = THREE.SRGBColorSpace;
  return cachedStreakTexture;
}

const CFG = SPEED_SENSE_CONFIG.windStreaks;

// Hoisted scratch math (zero per-frame allocations)
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _rollQuat = new THREE.Quaternion();
const _matrix = new THREE.Matrix4();
const _Y_AXIS = new THREE.Vector3(0, 1, 0);
const _Z_AXIS = new THREE.Vector3(0, 0, 1);

function randomRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function respawnStreak(slot: StreakSlot, fullDepth: boolean): void {
  // Keep a small central tunnel clear right in front of the windshield/reticle
  let x = randomRange(-CFG.boxHalfWidth, CFG.boxHalfWidth);
  if (Math.abs(x) < 1.6) {
    x = (x < 0 ? -1 : 1) * (1.6 + Math.random() * 2.5);
  }
  slot.x = x;
  slot.y = randomRange(CFG.boxMinY, CFG.boxMaxY);
  slot.z = fullDepth
    ? randomRange(CFG.boxMinZ, CFG.boxMaxZ)
    : randomRange(CFG.spawnMinZ, CFG.boxMaxZ);
  slot.speedJitter = 0.85 + Math.random() * 0.35;
  slot.lengthJitter = 0.75 + Math.random() * 0.55;
}

/**
 * Single-draw-call instanced 3D wind streaks streaming past the vehicle at high speed.
 */
export function SpeedWindStreaksFx() {
  const playerStoreApi = usePlayerStoreApi();
  const mode = useCameraModeValue();
  const isDroneRef = useRef(isDroneMode(mode));
  isDroneRef.current = isDroneMode(mode);

  const meshRef = useRef<THREE.InstancedMesh | null>(null);

  const streaks = useMemo<StreakSlot[]>(() => {
    const arr: StreakSlot[] = [];
    for (let i = 0; i < CFG.count; i += 1) {
      const slot: StreakSlot = {
        x: 0,
        y: 2,
        z: 10,
        speedJitter: 1,
        lengthJitter: 1,
      };
      respawnStreak(slot, true);
      arr.push(slot);
    }
    return arr;
  }, []);

  const geometry = useMemo(() => {
    // Rotate so length runs along local +Z (travel axis) and width along local X
    const geo = new THREE.PlaneGeometry(CFG.width, CFG.length);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);

  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: getWindStreakTexture(),
        color: "#fff4e2",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    [],
  );

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useGameFrame((_, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const {
      playerBody: body,
      speedSenseRef,
      paused,
      destroyed,
      vehicleHalted,
    } = playerStoreApi.getState();
    const { windFactor, forwardSpeed } = speedSenseRef.current;

    if (
      paused ||
      destroyed ||
      vehicleHalted ||
      isDroneRef.current ||
      windFactor <= 0.002
    ) {
      mesh.visible = false;
      material.opacity = 0;
      return;
    }

    mesh.visible = true;
    material.opacity = windFactor * CFG.maxOpacity;

    // Procedurally scale active streak density, length & speed from 82 km/h upward
    const activeCount = Math.max(
      CFG.minCount,
      Math.min(
        CFG.count,
        Math.round(THREE.MathUtils.lerp(CFG.minCount, CFG.count, windFactor)),
      ),
    );
    mesh.count = activeCount;

    const heading = body.heading;
    const sinH = Math.sin(heading);
    const cosH = Math.cos(heading);
    const bx = body.position.x;
    const by = body.position.y;
    const bz = body.position.z;
    const travelStep = Math.abs(forwardSpeed) * CFG.speedMultiplier * delta;
    const lengthScale = THREE.MathUtils.lerp(
      CFG.minLengthScale,
      CFG.maxLengthScale,
      windFactor,
    );

    _yawQuat.setFromAxisAngle(_Y_AXIS, heading);

    for (let i = 0; i < activeCount; i += 1) {
      const s = streaks[i];
      s.z -= travelStep * s.speedJitter;
      if (s.z < CFG.boxMinZ) {
        respawnStreak(s, false);
      }

      // Local (+X left, +Y up, +Z forward) -> world coordinates
      _pos.set(
        bx + s.x * cosH + s.z * sinH,
        by + s.y,
        bz - s.x * sinH + s.z * cosH,
      );

      // Bank ribbon normal toward chase camera (~y=5.5) so streaks never vanish edge-on
      const roll = Math.atan2(s.x, Math.max(0.6, 5.5 - s.y));
      _rollQuat.setFromAxisAngle(_Z_AXIS, roll);
      _quat.copy(_yawQuat).multiply(_rollQuat);

      _scale.set(1, 1, lengthScale * s.lengthJitter);
      _matrix.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
  }, "vfx");

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, CFG.count]}
      visible={false}
      frustumCulled={false}
      renderOrder={2}
    />
  );
}
