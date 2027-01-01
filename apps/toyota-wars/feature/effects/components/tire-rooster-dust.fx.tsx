// apps/toyota-wars/feature/effects/components/tire-rooster-dust.fx.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TIME_OF_DAY } from "@toyota/missions";
import { useGameFrame } from "@/render-loop";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { useMission } from "@/store/missions/mission-selectors";
import { useCameraModeValue } from "@/store/camera-mode/camera-mode-selectors";
import { isDroneMode } from "@/feature/drone/drone.types";
import { SPEED_SENSE_CONFIG } from "@/lib/vehicles/speed-sense";
import { getCloudTexture } from "../explosion-recipe";

const CFG = SPEED_SENSE_CONFIG.tireDust;

type DustParticle = {
  active: boolean;
  age: number;
  life: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  rotation: number;
  spinSpeed: number;
  sizeJitter: number;
  opacityPeak: number;
};

// Hoisted scratch math (zero per-frame allocations)
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spinQuat = new THREE.Quaternion();
const _matrix = new THREE.Matrix4();
const _Z_AXIS = new THREE.Vector3(0, 0, 1);

function sandTintForTimeOfDay(timeOfDay?: string): string {
  if (timeOfDay === TIME_OF_DAY.NIGHT) return "#4a5368";
  if (timeOfDay === TIME_OF_DAY.DUSK || timeOfDay === TIME_OF_DAY.DAWN) {
    return "#c99b6d";
  }
  return "#d7b68a";
}

/**
 * Single-draw-call instanced pool of camera-facing desert sand rooster tails
 * emitted from grounded rear raycast wheel contact patches.
 */
export function TireRoosterDustFx() {
  const playerStoreApi = usePlayerStoreApi();
  const { mission } = useMission();
  const mode = useCameraModeValue();
  const isDroneRef = useRef(isDroneMode(mode));
  isDroneRef.current = isDroneMode(mode);

  const meshRef = useRef<THREE.InstancedMesh | null>(null);
  const cursorRef = useRef(0);
  const emitAccumRef = useRef<[number, number]>([0, 0]);

  const particles = useMemo<DustParticle[]>(
    () =>
      Array.from({ length: CFG.poolSize }, () => ({
        active: false,
        age: 0,
        life: 1,
        px: 0,
        py: 0,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotation: 0,
        spinSpeed: 0,
        sizeJitter: 1,
        opacityPeak: CFG.startOpacity,
      })),
    [],
  );

  const { geometry, opacityAttr } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const opacities = new Float32Array(CFG.poolSize);
    const attr = new THREE.InstancedBufferAttribute(opacities, 1);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aOpacity", attr);
    return { geometry: geo, opacityAttr: attr };
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uMap: { value: getCloudTexture() },
          uColor: { value: new THREE.Color("#d7b68a") },
        },
        vertexShader: /* glsl */ `
          attribute float aOpacity;
          varying vec2 vUv;
          varying float vOpacity;
          void main() {
            vUv = uv;
            vOpacity = aOpacity;
            #ifdef USE_INSTANCING
              vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
            #else
              vec4 worldPos = modelMatrix * vec4(position, 1.0);
            #endif
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying float vOpacity;
          void main() {
            vec4 tex = texture2D(uMap, vUv);
            float alpha = tex.a * vOpacity;
            if (alpha < 0.004) discard;
            gl_FragColor = vec4(uColor * tex.rgb, alpha);
          }
        `,
      }),
    [],
  );

  useEffect(() => {
    material.uniforms.uColor.value.set(sandTintForTimeOfDay(mission?.timeOfDay));
  }, [material, mission?.timeOfDay]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  useGameFrame((state, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;

    const {
      playerBody: body,
      speedSenseRef,
      paused,
      destroyed,
      vehicleHalted,
    } = playerStoreApi.getState();

    if (paused) return;

    const { speedRatio, forwardSpeed } = speedSenseRef.current;
    const canEmit =
      !destroyed &&
      !vehicleHalted &&
      !isDroneRef.current &&
      speedRatio > CFG.minSpeedRatio;

    // 1. Emit new rooster-tail puffs from grounded rear wheel contacts (RL = 2, RR = 3)
    if (canEmit) {
      const heading = body.heading;
      const fwdX = Math.sin(heading);
      const fwdZ = Math.cos(heading);
      // +X is driver-left in Three.js +Z-forward frame
      const leftX = cosOf(heading);
      const leftZ = -fwdX;
      const moveSign = forwardSpeed >= 0 ? 1 : -1;
      const basePerWheelRate =
        THREE.MathUtils.lerp(CFG.minSpawnRate, CFG.maxSpawnRate, speedRatio) *
        0.5;

      for (let wIdx = 0; wIdx < 2; wIdx += 1) {
        const wheel = body.wheels[wIdx + 2]; // 2 = RL, 3 = RR
        if (!wheel.grounded) {
          emitAccumRef.current[wIdx] = 0;
          continue;
        }

        const absSlip = Math.abs(wheel.lateralSlip);
        const drifting = absSlip > CFG.driftSlipThreshold;
        const rate = drifting ? basePerWheelRate * 2 : basePerWheelRate;
        emitAccumRef.current[wIdx] += rate * delta;

        // Limit burst per frame to avoid clumping on frame hitches
        let spawns = Math.min(3, Math.floor(emitAccumRef.current[wIdx]));
        emitAccumRef.current[wIdx] -= spawns;

        const sideSign = wIdx === 0 ? 1 : -1; // RL = +left, RR = -left
        while (spawns > 0) {
          spawns -= 1;
          const p = particles[cursorRef.current++ % CFG.poolSize];
          p.active = true;
          p.age = 0;
          p.life =
            CFG.minLife + Math.random() * (CFG.maxLife - CFG.minLife);
          p.px = wheel.worldContact.x + (Math.random() - 0.5) * 0.35;
          p.py = wheel.worldContact.y + 0.25 + Math.random() * 0.15;
          p.pz = wheel.worldContact.z + (Math.random() - 0.5) * 0.35;

          const kickBack = (1.6 + speedRatio * 3.8) * moveSign;
          const outward =
            sideSign * (0.9 + Math.random() * 1.3 + (drifting ? 1.4 : 0));
          const lateralKick = drifting ? -wheel.lateralSlip * 0.22 : 0;

          p.vx =
            -fwdX * kickBack +
            leftX * (outward + lateralKick) +
            (Math.random() - 0.5) * 0.9;
          p.vy =
            1.15 +
            speedRatio * 1.65 +
            (drifting ? 0.8 : 0) +
            Math.random() * 0.7;
          p.vz =
            -fwdZ * kickBack +
            leftZ * (outward + lateralKick) +
            (Math.random() - 0.5) * 0.9;

          p.rotation = Math.random() * Math.PI * 2;
          p.spinSpeed = (Math.random() - 0.5) * 1.3;
          p.sizeJitter = 0.8 + Math.random() * 0.45 + (drifting ? 0.2 : 0);
          p.opacityPeak = CFG.startOpacity * (drifting ? 1.15 : 1);
        }
      }
    }

    // 2. Step particles & write billboarded instance matrices + opacities
    const camQuat = state.camera.quaternion;
    const opacityArray = opacityAttr.array as Float32Array;
    const drag = Math.exp(-2.1 * delta);
    let anyActive = false;

    for (let i = 0; i < CFG.poolSize; i += 1) {
      const p = particles[i];
      if (!p.active) {
        opacityArray[i] = 0;
        continue;
      }

      p.age += delta;
      const t = p.age / p.life;
      if (t >= 1) {
        p.active = false;
        opacityArray[i] = 0;
        _scale.set(0, 0, 0);
        _matrix.compose(_pos.set(0, -1000, 0), camQuat, _scale);
        mesh.setMatrixAt(i, _matrix);
        continue;
      }

      anyActive = true;
      p.vx *= drag;
      p.vy = p.vy * drag + 0.35 * delta;
      p.vz *= drag;
      p.px += p.vx * delta;
      p.py += p.vy * delta;
      p.pz += p.vz * delta;
      p.rotation += p.spinSpeed * delta;

      const s =
        THREE.MathUtils.lerp(CFG.startScale, CFG.endScale, t) * p.sizeJitter;
      // Brief fade-in prevents popping, then smooth fade from 0.35 down to 0
      const fadeIn = Math.min(1, p.age / 0.08);
      opacityArray[i] = p.opacityPeak * fadeIn * Math.pow(1 - t, 1.35);

      _spinQuat.setFromAxisAngle(_Z_AXIS, p.rotation);
      _quat.copy(camQuat).multiply(_spinQuat);
      _pos.set(p.px, p.py, p.pz);
      _scale.set(s, s, 1);
      _matrix.compose(_pos, _quat, _scale);
      mesh.setMatrixAt(i, _matrix);
    }

    mesh.visible = anyActive;
    if (anyActive) {
      mesh.instanceMatrix.needsUpdate = true;
      opacityAttr.needsUpdate = true;
    }
  }, "vfx");

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, CFG.poolSize]}
      visible={false}
      frustumCulled={false}
      renderOrder={1}
    />
  );
}

function cosOf(angle: number): number {
  return Math.cos(angle);
}
