// apps/toyota-wars/feature/effects/components/wreck-fire-plume.fx.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGameFrame } from "@/render-loop";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { getFailureState } from "@/lib/game/failure-sequence";
import { getWreckProfile } from "@/lib/vehicles/wreck-profile";
import { useArenaRuntime } from "@/store/arena/arena-selectors";

const MAX_ACTIVE_BURNS = 12;
const MAX_SMOKE = 440;
const MAX_FIRE = 160;
const FIRE_LIGHT_POOL = 2;

// Consistent desert crosswind shear (drifts tall black smoke column diagonally)
const WIND_X = 3.4;
const WIND_Z = 1.65;

const SMOKE_EMIT_INTERVAL_SEC = 0.2;
const FIRE_EMIT_INTERVAL_SEC = 0.09;
const FULL_ROAR_DURATION_SEC = 75;

interface ActiveBurn {
  active: boolean;
  unitId: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  anchors: readonly (readonly [number, number, number])[];
  smokeScale: number;
  seed: number;
  age: number;
  smokeAcc: number;
  fireAcc: number;
  anchorCursor: number;
}

function createBillowingSmokeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  // Layered off-center puffs create an organic billowing smoke silhouette
  const lobes: readonly [number, number, number, number][] = [
    [128, 128, 92, 0.72],
    [98, 114, 68, 0.58],
    [156, 118, 70, 0.58],
    [116, 152, 66, 0.52],
    [148, 148, 60, 0.5],
    [124, 96, 56, 0.48],
    [88, 142, 48, 0.36],
    [166, 138, 46, 0.34],
  ];

  for (const [cx, cy, r, peak] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
    grad.addColorStop(0, `rgba(255,255,255,${peak})`);
    grad.addColorStop(0.55, `rgba(255,255,255,${peak * 0.55})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createFlameTongueTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  // Tapered multi-tongue flame card (bright base -> licking tips at top)
  const tongues: readonly [number, number, number, number, number][] = [
    [128, 158, 64, 92, 0.95],
    [98, 168, 44, 78, 0.78],
    [158, 168, 44, 76, 0.76],
    [124, 114, 34, 72, 0.72],
    [142, 126, 28, 64, 0.62],
    [110, 128, 28, 62, 0.6],
  ];

  for (const [cx, cy, rx, ry, peak] of tongues) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx / 100, ry / 100);
    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, 100);
    grad.addColorStop(0, `rgba(255,255,255,${peak})`);
    grad.addColorStop(0.45, `rgba(255,255,255,${peak * 0.6})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 100, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

class SmokePlumePool {
  readonly mesh: THREE.InstancedMesh;
  readonly material: THREE.ShaderMaterial;
  readonly texture: THREE.CanvasTexture;

  private readonly spawnPos = new Float32Array(MAX_SMOKE * 3);
  private readonly vel = new Float32Array(MAX_SMOKE * 3);
  private readonly params = new Float32Array(MAX_SMOKE * 4); // [spawnTime, life, baseSize, seed]
  private readonly spawnPosAttr: THREE.InstancedBufferAttribute;
  private readonly velAttr: THREE.InstancedBufferAttribute;
  private readonly paramsAttr: THREE.InstancedBufferAttribute;
  private cursor = 0;

  constructor() {
    this.texture = createBillowingSmokeTexture();
    const geo = new THREE.PlaneGeometry(1, 1);

    // Seed spawnTimes far in the past so unused instances start invisible
    for (let i = 0; i < MAX_SMOKE; i += 1) {
      this.params[i * 4] = -9999;
      this.params[i * 4 + 1] = 1;
    }

    this.spawnPosAttr = new THREE.InstancedBufferAttribute(this.spawnPos, 3);
    this.velAttr = new THREE.InstancedBufferAttribute(this.vel, 3);
    this.paramsAttr = new THREE.InstancedBufferAttribute(this.params, 4);
    this.spawnPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.velAttr.setUsage(THREE.DynamicDrawUsage);
    this.paramsAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute("aSpawnPos", this.spawnPosAttr);
    geo.setAttribute("aVel", this.velAttr);
    geo.setAttribute("aParams", this.paramsAttr);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uMap: { value: this.texture },
        uWind: { value: new THREE.Vector2(WIND_X, WIND_Z) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSpawnPos;
        attribute vec3 aVel;
        attribute vec4 aParams; // x: spawnTime, y: life, z: baseSize, w: seed

        uniform float uTime;
        uniform vec2 uWind;

        varying vec2 vUv;
        varying float vAgeNorm;
        varying float vSeed;

        void main() {
          float age = uTime - aParams.x;
          float life = max(aParams.y, 0.001);
          float t = age / life;
          vAgeNorm = t;
          vSeed = aParams.w;
          vUv = uv;

          if (age < 0.0 || t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          // Rising thermal buoyancy + altitude-amplified desert crosswind shear
          float rise = aVel.y * age + 0.24 * age * age;
          float windFactor = age + 0.055 * age * age;
          float sway = sin(age * 1.35 + aParams.w * 6.2831) * (0.4 + t * 2.2);
          float swayZ = cos(age * 1.1 + aParams.w * 12.566) * (0.35 + t * 1.9);

          vec3 worldCenter = aSpawnPos + vec3(
            aVel.x * age + uWind.x * windFactor + sway,
            rise,
            aVel.z * age + uWind.y * windFactor + swayZ
          );

          // Thickens dramatically as the black oil plume climbs into the sky
          float size = aParams.z * mix(1.0, 4.8, pow(t, 0.72));

          float rot = aParams.w * 6.2831 + (aParams.w > 0.5 ? 1.0 : -1.0) * age * 0.32;
          float c = cos(rot);
          float s = sin(rot);
          vec2 rotated = vec2(
            position.x * c - position.y * s,
            position.x * s + position.y * c
          ) * size;

          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 worldPos = worldCenter + camRight * rotated.x + camUp * rotated.y;

          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;

        varying vec2 vUv;
        varying float vAgeNorm;
        varying float vSeed;

        void main() {
          if (vAgeNorm < 0.0 || vAgeNorm >= 1.0) discard;
          float mask = texture2D(uMap, vUv).a;
          if (mask < 0.02) discard;

          float fadeIn = smoothstep(0.0, 0.08, vAgeNorm);
          float fadeOut = 1.0 - smoothstep(0.58, 1.0, vAgeNorm);
          float alpha = mask * fadeIn * fadeOut * 0.9;
          if (alpha < 0.01) discard;

          // Soot-black diesel smoke with subtle fiery underglow right above the flames
          vec3 soot = mix(vec3(0.045, 0.04, 0.038), vec3(0.11, 0.10, 0.095), smoothstep(0.25, 0.95, vAgeNorm));
          float fireGlow = (1.0 - smoothstep(0.02, 0.18, vAgeNorm)) * (1.0 - vUv.y * 0.7);
          vec3 col = mix(soot, vec3(0.95, 0.34, 0.06), fireGlow * 0.65);

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, MAX_SMOKE);
    this.mesh.name = "fx:wreck-smoke-plumes";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;

    const identity = new THREE.Matrix4();
    for (let i = 0; i < MAX_SMOKE; i += 1) {
      this.mesh.setMatrixAt(i, identity);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    nowSec: number,
    life: number,
    baseSize: number,
    seed: number,
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_SMOKE;

    const p3 = idx * 3;
    this.spawnPos[p3] = x;
    this.spawnPos[p3 + 1] = y;
    this.spawnPos[p3 + 2] = z;

    this.vel[p3] = vx;
    this.vel[p3 + 1] = vy;
    this.vel[p3 + 2] = vz;

    const p4 = idx * 4;
    this.params[p4] = nowSec;
    this.params[p4 + 1] = life;
    this.params[p4 + 2] = baseSize;
    this.params[p4 + 3] = seed;

    this.spawnPosAttr.addUpdateRange(p3, 3);
    this.velAttr.addUpdateRange(p3, 3);
    this.paramsAttr.addUpdateRange(p4, 4);
    this.spawnPosAttr.needsUpdate = true;
    this.velAttr.needsUpdate = true;
    this.paramsAttr.needsUpdate = true;
  }

  clear(): void {
    for (let i = 0; i < MAX_SMOKE; i += 1) {
      this.params[i * 4] = -9999;
    }
    this.paramsAttr.clearUpdateRanges();
    this.paramsAttr.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

class RoaringFirePool {
  readonly mesh: THREE.InstancedMesh;
  readonly material: THREE.ShaderMaterial;
  readonly texture: THREE.CanvasTexture;

  private readonly spawnPos = new Float32Array(MAX_FIRE * 3);
  private readonly vel = new Float32Array(MAX_FIRE * 3);
  private readonly params = new Float32Array(MAX_FIRE * 4); // [spawnTime, life, size, seed]
  private readonly spawnPosAttr: THREE.InstancedBufferAttribute;
  private readonly velAttr: THREE.InstancedBufferAttribute;
  private readonly paramsAttr: THREE.InstancedBufferAttribute;
  private cursor = 0;

  constructor() {
    this.texture = createFlameTongueTexture();
    const geo = new THREE.PlaneGeometry(1, 1.35);

    for (let i = 0; i < MAX_FIRE; i += 1) {
      this.params[i * 4] = -9999;
      this.params[i * 4 + 1] = 1;
    }

    this.spawnPosAttr = new THREE.InstancedBufferAttribute(this.spawnPos, 3);
    this.velAttr = new THREE.InstancedBufferAttribute(this.vel, 3);
    this.paramsAttr = new THREE.InstancedBufferAttribute(this.params, 4);
    this.spawnPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.velAttr.setUsage(THREE.DynamicDrawUsage);
    this.paramsAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute("aSpawnPos", this.spawnPosAttr);
    geo.setAttribute("aVel", this.velAttr);
    geo.setAttribute("aParams", this.paramsAttr);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uTime: { value: 0 },
        uMap: { value: this.texture },
        uWind: { value: new THREE.Vector2(WIND_X * 0.45, WIND_Z * 0.45) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSpawnPos;
        attribute vec3 aVel;
        attribute vec4 aParams; // x: spawnTime, y: life, z: size, w: seed

        uniform float uTime;
        uniform vec2 uWind;

        varying vec2 vUv;
        varying float vAgeNorm;

        void main() {
          float age = uTime - aParams.x;
          float life = max(aParams.y, 0.001);
          float t = age / life;
          vAgeNorm = t;
          vUv = uv;

          if (age < 0.0 || t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float flicker = sin(age * 16.0 + aParams.w * 25.0) * 0.14;
          vec3 worldCenter = aSpawnPos + vec3(
            aVel.x * age + uWind.x * age * age * 0.65 + flicker,
            aVel.y * age,
            aVel.z * age + uWind.y * age * age * 0.65
          );

          // Swells quickly then tapers at flame tips
          float widthScale = aParams.z * (0.75 + 0.55 * sin(t * 3.14159));
          float heightScale = aParams.z * (0.85 + 0.65 * t);

          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 worldUp  = vec3(0.0, 1.0, 0.0);
          vec3 worldPos = worldCenter
            + camRight * (position.x * widthScale)
            + worldUp  * ((position.y + 0.35) * heightScale);

          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;

        varying vec2 vUv;
        varying float vAgeNorm;

        void main() {
          if (vAgeNorm < 0.0 || vAgeNorm >= 1.0) discard;
          float mask = texture2D(uMap, vUv).a;
          if (mask < 0.02) discard;

          float fade = smoothstep(0.0, 0.12, vAgeNorm) * (1.0 - smoothstep(0.35, 1.0, vAgeNorm));
          float alpha = mask * fade * 0.92;
          if (alpha < 0.01) discard;

          // HDR flame gradient (>1.0 triggers selective UnrealBloomPass)
          vec3 core   = vec3(3.4, 2.2, 0.65);
          vec3 mid    = vec3(2.6, 0.88, 0.10);
          vec3 tip    = vec3(1.15, 0.18, 0.02);
          float heat  = clamp(vAgeNorm * 1.15 + vUv.y * 0.45, 0.0, 1.0);
          vec3 col    = heat < 0.45
            ? mix(core, mid, heat / 0.45)
            : mix(mid, tip, (heat - 0.45) / 0.55);

          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, MAX_FIRE);
    this.mesh.name = "fx:wreck-fire-flames";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;

    const identity = new THREE.Matrix4();
    for (let i = 0; i < MAX_FIRE; i += 1) {
      this.mesh.setMatrixAt(i, identity);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  emit(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    nowSec: number,
    life: number,
    size: number,
    seed: number,
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_FIRE;

    const p3 = idx * 3;
    this.spawnPos[p3] = x;
    this.spawnPos[p3 + 1] = y;
    this.spawnPos[p3 + 2] = z;

    this.vel[p3] = vx;
    this.vel[p3 + 1] = vy;
    this.vel[p3 + 2] = vz;

    const p4 = idx * 4;
    this.params[p4] = nowSec;
    this.params[p4 + 1] = life;
    this.params[p4 + 2] = size;
    this.params[p4 + 3] = seed;

    this.spawnPosAttr.addUpdateRange(p3, 3);
    this.velAttr.addUpdateRange(p3, 3);
    this.paramsAttr.addUpdateRange(p4, 4);
    this.spawnPosAttr.needsUpdate = true;
    this.velAttr.needsUpdate = true;
    this.paramsAttr.needsUpdate = true;
  }

  clear(): void {
    for (let i = 0; i < MAX_FIRE; i += 1) {
      this.params[i * 4] = -9999;
    }
    this.paramsAttr.clearUpdateRanges();
    this.paramsAttr.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

/**
 * Pooled GPU-instanced towering black oil-smoke plumes + roaring HDR base fire
 * for every destroyed vehicle (2 draw calls total + 2 pooled fire PointLights).
 */
export function WreckFirePlumeFx() {
  const { camera } = useThree();
  const arena = useArenaRuntime();
  const smokePool = useMemo(() => new SmokePlumePool(), []);
  const firePool = useMemo(() => new RoaringFirePool(), []);
  const simTimeRef = useRef(0);
  const lightRefs = useRef<Array<THREE.PointLight | null>>([null, null]);

  const burnsRef = useRef<ActiveBurn[]>(
    Array.from({ length: MAX_ACTIVE_BURNS }, () => ({
      active: false,
      unitId: "",
      x: 0,
      y: 0,
      z: 0,
      heading: 0,
      anchors: [[0, 0.85, 0]],
      smokeScale: 1,
      seed: 0,
      age: 0,
      smokeAcc: 0,
      fireAcc: 0,
      anchorCursor: 0,
    })),
  );

  useEffect(() => {
    return () => {
      smokePool.dispose();
      firePool.dispose();
    };
  }, [firePool, smokePool]);

  const emitSmokeForBurn = (burn: ActiveBurn, nowSec: number, preAge = 0) => {
    const anchor = burn.anchors[burn.anchorCursor % burn.anchors.length];
    burn.anchorCursor += 1;
    const cos = Math.cos(burn.heading);
    const sin = Math.sin(burn.heading);
    const wx = burn.x + anchor[0] * cos + anchor[2] * sin + (Math.random() - 0.5) * 0.9;
    const wy = burn.y + anchor[1] + 0.55;
    const wz = burn.z - anchor[0] * sin + anchor[2] * cos + (Math.random() - 0.5) * 0.9;

    const life = (6.8 + Math.random() * 3.4) * burn.smokeScale;
    const vy = (3.4 + Math.random() * 1.45) * burn.smokeScale;
    const baseSize = (1.55 + Math.random() * 0.75) * burn.smokeScale;
    smokePool.emit(
      wx,
      wy,
      wz,
      (Math.random() - 0.5) * 0.6,
      vy,
      (Math.random() - 0.5) * 0.6,
      nowSec - preAge,
      life,
      baseSize,
      Math.random(),
    );
  };

  const emitFireForBurn = (burn: ActiveBurn, nowSec: number) => {
    const anchor = burn.anchors[burn.anchorCursor % burn.anchors.length];
    burn.anchorCursor += 1;
    const cos = Math.cos(burn.heading);
    const sin = Math.sin(burn.heading);
    const wx = burn.x + anchor[0] * cos + anchor[2] * sin + (Math.random() - 0.5) * 1.1;
    const wy = burn.y + anchor[1] * 0.65;
    const wz = burn.z - anchor[0] * sin + anchor[2] * cos + (Math.random() - 0.5) * 1.1;

    const smolderScale =
      burn.age > FULL_ROAR_DURATION_SEC ? 0.68 : 1.0;
    const life = 0.45 + Math.random() * 0.45;
    const vy = (2.8 + Math.random() * 2.2) * smolderScale;
    const size = (1.85 + Math.random() * 1.15) * burn.smokeScale * smolderScale;
    firePool.emit(
      wx,
      wy,
      wz,
      (Math.random() - 0.5) * 0.7,
      vy,
      (Math.random() - 0.5) * 0.7,
      nowSec,
      life,
      size,
      Math.random(),
    );
  };

  useFxEvent("vehicleDestroyed", (event) => {
    const burns = burnsRef.current;
    // Reuse existing slot for same unitId, else first inactive, else oldest
    let slot = burns.find((b) => b.active && b.unitId === event.unitId);
    if (!slot) slot = burns.find((b) => !b.active);
    if (!slot) {
      slot = burns[0];
      for (let i = 1; i < burns.length; i += 1) {
        if (burns[i].age > slot.age) slot = burns[i];
      }
    }

    const profile = getWreckProfile(event.unitId);
    const groundY = arena.terrain.getHeight(event.position.x, event.position.z);

    slot.active = true;
    slot.unitId = event.unitId;
    slot.x = event.position.x;
    slot.y = groundY;
    slot.z = event.position.z;
    slot.heading = event.heading ?? 0;
    slot.anchors = profile.fireAnchors;
    slot.smokeScale = profile.smokeScale;
    slot.seed = profile.seed;
    slot.age = 0;
    slot.smokeAcc = 0;
    slot.fireAcc = 0;
    slot.anchorCursor = 0;

    // Immediate burst of roaring flames + initial rising black smoke column
    const nowSec = simTimeRef.current;
    for (let i = 0; i < 6; i += 1) {
      emitFireForBurn(slot, nowSec);
    }
    for (let i = 0; i < 5; i += 1) {
      emitSmokeForBurn(slot, nowSec, i * 0.22);
    }
  });

  useFxEvent("clear", () => {
    const burns = burnsRef.current;
    for (let i = 0; i < burns.length; i += 1) {
      burns[i].active = false;
    }
    smokePool.clear();
    firePool.clear();
    for (let i = 0; i < FIRE_LIGHT_POOL; i += 1) {
      const light = lightRefs.current[i];
      if (light) light.intensity = 0;
    }
  });

  useGameFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05) * getFailureState().timeScale;
    simTimeRef.current += dt;
    const nowSec = simTimeRef.current;

    smokePool.material.uniforms.uTime.value = nowSec;
    firePool.material.uniforms.uTime.value = nowSec;

    const burns = burnsRef.current;

    // Track 2 closest burning wrecks for dynamic flickering firelight
    let near0: ActiveBurn | null = null;
    let near1: ActiveBurn | null = null;
    let dist0 = Infinity;
    let dist1 = Infinity;

    for (let i = 0; i < burns.length; i += 1) {
      const burn = burns[i];
      if (!burn.active) continue;

      burn.age += dt;
      burn.smokeAcc += dt;
      burn.fireAcc += dt;

      const smokeStep = SMOKE_EMIT_INTERVAL_SEC / burn.smokeScale;
      while (burn.smokeAcc >= smokeStep) {
        burn.smokeAcc -= smokeStep;
        emitSmokeForBurn(burn, nowSec);
      }

      const fireStep =
        burn.age > FULL_ROAR_DURATION_SEC
          ? FIRE_EMIT_INTERVAL_SEC * 1.45
          : FIRE_EMIT_INTERVAL_SEC;
      while (burn.fireAcc >= fireStep) {
        burn.fireAcc -= fireStep;
        emitFireForBurn(burn, nowSec);
      }

      const dx = burn.x - camera.position.x;
      const dz = burn.z - camera.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < dist0) {
        near1 = near0;
        dist1 = dist0;
        near0 = burn;
        dist0 = dSq;
      } else if (dSq < dist1) {
        near1 = burn;
        dist1 = dSq;
      }
    }

    const closest = [near0, near1];
    for (let i = 0; i < FIRE_LIGHT_POOL; i += 1) {
      const light = lightRefs.current[i];
      const burn = closest[i];
      if (!light) continue;
      if (!burn) {
        light.intensity = 0;
        continue;
      }
      const flicker =
        0.78 +
        0.22 * Math.sin(nowSec * 15.0 + burn.seed * 30.0) +
        0.12 * Math.sin(nowSec * 27.0 + burn.seed * 11.0);
      const smolder = burn.age > FULL_ROAR_DURATION_SEC ? 0.65 : 1.0;
      light.position.set(burn.x, burn.y + 2.2, burn.z);
      light.intensity = 14 * flicker * smolder;
    }
  }, "vfx");

  return (
    <group name="fx:wreck-fire-plumes">
      <primitive object={smokePool.mesh} />
      <primitive object={firePool.mesh} />
      <pointLight
        ref={(el) => {
          lightRefs.current[0] = el;
        }}
        color="#ff6a1a"
        intensity={0}
        distance={20}
        decay={2}
      />
      <pointLight
        ref={(el) => {
          lightRefs.current[1] = el;
        }}
        color="#ff6a1a"
        intensity={0}
        distance={20}
        decay={2}
      />
    </group>
  );
}
