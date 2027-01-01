// apps/toyota-wars/feature/effects/components/vehicle-damage-smoke.fx.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { partHealthRatio } from "@toyota/combat";
import {
  useVehicleDamage,
  useVehicleIdentity,
} from "@/store/vehicle/vehicle-selectors";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useGameFrame } from "@/render-loop";
import { getFailureState } from "@/lib/game/failure-sequence";

const HOOD_SMOKE_POSITION: [number, number, number] = [0, 0.95, 1.9];
// HP < 50% -> light gray smoke; HP < 25% (severity >= 0.5) -> dark charcoal smoke + orange embers
const DAMAGE_SMOKE_THRESHOLD = 0.5;
const CRITICAL_EMBER_SEVERITY = 0.5;
const CRITICAL_FIRE_SEVERITY = 0.62;
const MAX_EMIT_DISTANCE_SQ = 320 * 320;

const MAX_DAMAGE_SMOKE = 440;
const MAX_DAMAGE_FIRE = 120;
const MAX_DAMAGE_EMBERS = 96;

// Shared desert crosswind direction matching wreck smoke plumes
const WIND_X = 2.6;
const WIND_Z = 1.25;

interface DamageEmitterEntry {
  readonly unitId: string;
  marker: THREE.Object3D;
  severity: number;
  smokeAcc: number;
  fireAcc: number;
  emberAcc: number;
  hasLastPos: boolean;
  lastX: number;
  lastY: number;
  lastZ: number;
}

const activeDamageEmitters = new Map<string, DamageEmitterEntry>();
const WORLD_POS = new THREE.Vector3();

/**
 * Generates a 2x2 procedural sprite sheet of 4 distinct turbulent multi-lobe
 * smoke clouds so engine smoke reads organic and volumetric rather than soft circles.
 */
function createSmokeAtlasTexture(): THREE.CanvasTexture {
  const size = 512;
  const half = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  const tiles: readonly (readonly [number, number, number, number][])[] = [
    [
      [128, 128, 86, 0.72],
      [96, 112, 62, 0.56],
      [158, 118, 66, 0.54],
      [114, 156, 58, 0.48],
      [148, 152, 54, 0.46],
      [126, 94, 52, 0.45],
    ],
    [
      [126, 132, 82, 0.7],
      [100, 102, 58, 0.58],
      [154, 106, 60, 0.54],
      [92, 146, 54, 0.48],
      [162, 148, 52, 0.46],
      [130, 166, 50, 0.42],
    ],
    [
      [132, 124, 84, 0.72],
      [94, 124, 62, 0.55],
      [162, 130, 58, 0.52],
      [118, 92, 54, 0.52],
      [146, 160, 56, 0.48],
      [106, 158, 46, 0.4],
    ],
    [
      [124, 130, 84, 0.72],
      [104, 108, 64, 0.56],
      [156, 114, 60, 0.52],
      [154, 154, 58, 0.48],
      [94, 150, 50, 0.44],
      [134, 96, 50, 0.46],
    ],
  ];

  for (let t = 0; t < 4; t += 1) {
    const ox = (t % 2) * half;
    const oy = Math.floor(t / 2) * half;
    for (const [cx, cy, r, peak] of tiles[t]) {
      const grad = ctx.createRadialGradient(
        ox + cx,
        oy + cy,
        r * 0.14,
        ox + cx,
        oy + cy,
        r,
      );
      grad.addColorStop(0, `rgba(255,255,255,${peak})`);
      grad.addColorStop(0.52, `rgba(255,255,255,${peak * 0.56})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(ox + cx, oy + cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createEngineFlameTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  const tongues: readonly [number, number, number, number, number][] = [
    [64, 80, 30, 44, 0.96],
    [48, 86, 20, 36, 0.78],
    [80, 86, 20, 34, 0.74],
    [64, 54, 16, 32, 0.68],
  ];

  for (const [cx, cy, rx, ry, peak] of tongues) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx / 50, ry / 50);
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 50);
    grad.addColorStop(0, `rgba(255,255,255,${peak})`);
    grad.addColorStop(0.48, `rgba(255,255,255,${peak * 0.55})`);
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 50, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

class DamageSmokePool {
  readonly mesh: THREE.InstancedMesh;
  readonly material: THREE.ShaderMaterial;
  readonly texture: THREE.CanvasTexture;

  private readonly spawnPos = new Float32Array(MAX_DAMAGE_SMOKE * 3);
  private readonly vel = new Float32Array(MAX_DAMAGE_SMOKE * 3);
  private readonly params = new Float32Array(MAX_DAMAGE_SMOKE * 4); // [spawnTime, life, baseSize, seed]
  private readonly meta = new Float32Array(MAX_DAMAGE_SMOKE * 2); // [severity, tileIndex]
  private readonly spawnPosAttr: THREE.InstancedBufferAttribute;
  private readonly velAttr: THREE.InstancedBufferAttribute;
  private readonly paramsAttr: THREE.InstancedBufferAttribute;
  private readonly metaAttr: THREE.InstancedBufferAttribute;
  private cursor = 0;

  constructor() {
    this.texture = createSmokeAtlasTexture();
    const geo = new THREE.PlaneGeometry(1, 1);

    for (let i = 0; i < MAX_DAMAGE_SMOKE; i += 1) {
      this.params[i * 4] = -9999;
      this.params[i * 4 + 1] = 1;
    }

    this.spawnPosAttr = new THREE.InstancedBufferAttribute(this.spawnPos, 3);
    this.velAttr = new THREE.InstancedBufferAttribute(this.vel, 3);
    this.paramsAttr = new THREE.InstancedBufferAttribute(this.params, 4);
    this.metaAttr = new THREE.InstancedBufferAttribute(this.meta, 2);
    this.spawnPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.velAttr.setUsage(THREE.DynamicDrawUsage);
    this.paramsAttr.setUsage(THREE.DynamicDrawUsage);
    this.metaAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute("aSpawnPos", this.spawnPosAttr);
    geo.setAttribute("aVel", this.velAttr);
    geo.setAttribute("aParams", this.paramsAttr);
    geo.setAttribute("aMeta", this.metaAttr);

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
        attribute vec2 aMeta;   // x: severity (0..1), y: tileIndex (0..3)

        uniform float uTime;
        uniform vec2 uWind;

        varying vec2 vAtlasUv;
        varying vec2 vLocalUv;
        varying float vAgeNorm;
        varying float vSeverity;

        void main() {
          float age = uTime - aParams.x;
          float life = max(aParams.y, 0.001);
          float t = age / life;
          vAgeNorm = t;
          vSeverity = aMeta.x;
          vLocalUv = uv;

          // Map quad UV into 1 of 4 tiles in the 2x2 turbulent cloud atlas
          float tile = floor(aMeta.y + 0.5);
          float col = mod(tile, 2.0);
          float row = floor(tile * 0.5);
          vAtlasUv = (uv + vec2(col, row)) * 0.5;

          if (age < 0.0 || t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          // Exponential slipstream drag on inherited truck velocity + thermal buoyancy + desert wind
          float drag = 1.65;
          float slipDist = (1.0 - exp(-drag * age)) / drag;
          float buoyancy = mix(1.4, 3.1, aMeta.x);
          float rise = aVel.y * slipDist + buoyancy * age + 0.14 * age * age;
          float windDrift = age * (0.45 + 0.55 * t);
          float curlX = sin(age * 2.4 + aParams.w * 6.2831) * (0.14 + t * 0.65);
          float curlZ = cos(age * 2.1 + aParams.w * 12.566) * (0.14 + t * 0.65);

          vec3 worldCenter = aSpawnPos + vec3(
            aVel.x * slipDist + uWind.x * windDrift + curlX,
            rise,
            aVel.z * slipDist + uWind.y * windDrift + curlZ
          );

          // Natural billowing expansion from hood vent to trailing plume
          float expand = mix(2.7, 4.2, aMeta.x);
          float size = aParams.z * mix(0.65, expand, pow(t, 0.68));

          float rot = aParams.w * 6.2831 + (aParams.w > 0.5 ? 1.0 : -1.0) * age * 0.55;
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

        varying vec2 vAtlasUv;
        varying vec2 vLocalUv;
        varying float vAgeNorm;
        varying float vSeverity;

        void main() {
          if (vAgeNorm < 0.0 || vAgeNorm >= 1.0) discard;
          float mask = texture2D(uMap, vAtlasUv).a;
          if (mask < 0.02) discard;

          float fadeIn = smoothstep(0.0, 0.10, vAgeNorm);
          float fadeOut = 1.0 - smoothstep(0.45, 1.0, vAgeNorm);
          float peakAlpha = mix(0.46, 0.86, vSeverity);
          float alpha = mask * fadeIn * fadeOut * peakAlpha;
          if (alpha < 0.01) discard;

          // Progressive AAA damage smoke color ramp:
          // Light (0.0..0.35): sunlit pale radiator steam (#c4b8a8 -> #8a8076)
          // Heavy (0.35..0.72): churning charcoal oil smoke (#2f2b28 -> #191716)
          // Critical (0.72..1.0): dense soot-black smoke with warm hood fire underglow
          vec3 steamCore = vec3(0.58, 0.54, 0.49);
          vec3 steamLit  = vec3(0.86, 0.74, 0.60); // warm golden-hour rim light
          vec3 heavyDark = vec3(0.14, 0.13, 0.12);
          vec3 heavyRim  = vec3(0.32, 0.27, 0.23);
          vec3 critSoot  = vec3(0.045, 0.04, 0.038);

          float sunRim = smoothstep(0.25, 0.9, vLocalUv.y) * 0.65;
          vec3 lightSmoke = mix(steamCore, steamLit, sunRim);
          vec3 midSmoke   = mix(heavyDark, heavyRim, sunRim * 0.7);

          vec3 col = vSeverity < 0.45
            ? mix(lightSmoke, midSmoke, smoothstep(0.08, 0.45, vSeverity))
            : mix(midSmoke, critSoot, smoothstep(0.45, 0.88, vSeverity));

          // Internal orange engine-fire underglow at base of smoke when critical
          float fireFactor = smoothstep(0.62, 0.92, vSeverity)
            * (1.0 - smoothstep(0.02, 0.28, vAgeNorm))
            * (1.0 - vLocalUv.y * 0.75);
          col = mix(col, vec3(1.15, 0.42, 0.07), fireFactor * 0.72);

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, MAX_DAMAGE_SMOKE);
    this.mesh.name = "fx:vehicle-damage-smoke";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;

    const identity = new THREE.Matrix4();
    for (let i = 0; i < MAX_DAMAGE_SMOKE; i += 1) {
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
    severity: number,
    seed: number,
    tile: number,
  ): void {
    const idx = this.cursor;
    this.cursor = (this.cursor + 1) % MAX_DAMAGE_SMOKE;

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

    const p2 = idx * 2;
    this.meta[p2] = severity;
    this.meta[p2 + 1] = tile;

    this.spawnPosAttr.addUpdateRange(p3, 3);
    this.velAttr.addUpdateRange(p3, 3);
    this.paramsAttr.addUpdateRange(p4, 4);
    this.metaAttr.addUpdateRange(p2, 2);
    this.spawnPosAttr.needsUpdate = true;
    this.velAttr.needsUpdate = true;
    this.paramsAttr.needsUpdate = true;
    this.metaAttr.needsUpdate = true;
  }

  clear(): void {
    for (let i = 0; i < MAX_DAMAGE_SMOKE; i += 1) {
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

class EngineFirePool {
  readonly mesh: THREE.InstancedMesh;
  readonly material: THREE.ShaderMaterial;
  readonly texture: THREE.CanvasTexture;

  private readonly spawnPos = new Float32Array(MAX_DAMAGE_FIRE * 3);
  private readonly vel = new Float32Array(MAX_DAMAGE_FIRE * 3);
  private readonly params = new Float32Array(MAX_DAMAGE_FIRE * 4);
  private readonly spawnPosAttr: THREE.InstancedBufferAttribute;
  private readonly velAttr: THREE.InstancedBufferAttribute;
  private readonly paramsAttr: THREE.InstancedBufferAttribute;
  private cursor = 0;

  constructor() {
    this.texture = createEngineFlameTexture();
    const geo = new THREE.PlaneGeometry(1, 1.25);

    for (let i = 0; i < MAX_DAMAGE_FIRE; i += 1) {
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
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSpawnPos;
        attribute vec3 aVel;
        attribute vec4 aParams; // x: spawnTime, y: life, z: size, w: seed

        uniform float uTime;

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

          float drag = 2.6;
          float slipDist = (1.0 - exp(-drag * age)) / drag;
          float flicker = sin(age * 18.0 + aParams.w * 20.0) * 0.09;
          vec3 worldCenter = aSpawnPos + vec3(
            aVel.x * slipDist + flicker,
            aVel.y * age,
            aVel.z * slipDist
          );

          float wScale = aParams.z * (0.7 + 0.45 * sin(t * 3.14159));
          float hScale = aParams.z * (0.8 + 0.55 * t);

          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 worldUp  = vec3(0.0, 1.0, 0.0);
          vec3 worldPos = worldCenter
            + camRight * (position.x * wScale)
            + worldUp  * ((position.y + 0.25) * hScale);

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

          float fade = smoothstep(0.0, 0.14, vAgeNorm) * (1.0 - smoothstep(0.32, 1.0, vAgeNorm));
          float alpha = mask * fade * 0.88;
          if (alpha < 0.01) discard;

          // HDR engine-bay flames (>1.0 triggers selective UnrealBloomPass)
          vec3 core = vec3(3.1, 1.9, 0.52);
          vec3 mid  = vec3(2.3, 0.72, 0.08);
          vec3 tip  = vec3(1.0, 0.16, 0.02);
          float heat = clamp(vAgeNorm * 1.15 + vUv.y * 0.4, 0.0, 1.0);
          vec3 col = heat < 0.45
            ? mix(core, mid, heat / 0.45)
            : mix(mid, tip, (heat - 0.45) / 0.55);

          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, MAX_DAMAGE_FIRE);
    this.mesh.name = "fx:vehicle-damage-fire";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;

    const identity = new THREE.Matrix4();
    for (let i = 0; i < MAX_DAMAGE_FIRE; i += 1) {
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
    this.cursor = (this.cursor + 1) % MAX_DAMAGE_FIRE;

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
    for (let i = 0; i < MAX_DAMAGE_FIRE; i += 1) {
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

class EngineEmberPool {
  readonly mesh: THREE.InstancedMesh;
  readonly material: THREE.ShaderMaterial;

  private readonly spawnPos = new Float32Array(MAX_DAMAGE_EMBERS * 3);
  private readonly vel = new Float32Array(MAX_DAMAGE_EMBERS * 3);
  private readonly params = new Float32Array(MAX_DAMAGE_EMBERS * 4);
  private readonly spawnPosAttr: THREE.InstancedBufferAttribute;
  private readonly velAttr: THREE.InstancedBufferAttribute;
  private readonly paramsAttr: THREE.InstancedBufferAttribute;
  private cursor = 0;

  constructor() {
    const geo = new THREE.PlaneGeometry(0.11, 0.11);

    for (let i = 0; i < MAX_DAMAGE_EMBERS; i += 1) {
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
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSpawnPos;
        attribute vec3 aVel;
        attribute vec4 aParams; // x: spawnTime, y: life, z: size, w: seed

        uniform float uTime;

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

          vec3 worldCenter = aSpawnPos + vec3(
            aVel.x * age,
            aVel.y * age - 6.5 * age * age,
            aVel.z * age
          );

          float size = aParams.z * (1.0 - t * 0.65);
          vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 worldPos = worldCenter
            + camRight * (position.x * size)
            + camUp    * (position.y * size);

          gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        varying float vAgeNorm;

        void main() {
          if (vAgeNorm < 0.0 || vAgeNorm >= 1.0) discard;
          float d = length(vUv - 0.5);
          float glow = smoothstep(0.5, 0.05, d);
          float alpha = glow * (1.0 - vAgeNorm);
          if (alpha < 0.01) discard;
          vec3 col = mix(vec3(3.6, 1.75, 0.25), vec3(2.4, 0.45, 0.05), vAgeNorm);
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, MAX_DAMAGE_EMBERS);
    this.mesh.name = "fx:vehicle-damage-embers";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 4;

    const identity = new THREE.Matrix4();
    for (let i = 0; i < MAX_DAMAGE_EMBERS; i += 1) {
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
    this.cursor = (this.cursor + 1) % MAX_DAMAGE_EMBERS;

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
    for (let i = 0; i < MAX_DAMAGE_EMBERS; i += 1) {
      this.params[i * 4] = -9999;
    }
    this.paramsAttr.clearUpdateRanges();
    this.paramsAttr.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}

/**
 * Lightweight per-vehicle hood anchor. Registers damaged vehicles (player,
 * allies, and enemies alike) into the shared GPU-instanced `VehicleDamageSmokePoolFx`
 * with zero per-vehicle draw calls or particle allocations.
 */
export function VehicleDamageSmokeFx() {
  const { unitId } = useVehicleIdentity();
  const { health, maxHealth, partHealth, wrecked, destructionActive } =
    useVehicleDamage();
  const markerRef = useRef<THREE.Group>(null);

  const hullRatio = Math.max(0, Math.min(1, health / Math.max(1, maxHealth)));
  const engineRatio =
    partHealth?.engine !== undefined
      ? partHealthRatio(partHealth.engine, "engine", maxHealth)
      : 1;
  const effectiveRatio = Math.min(hullRatio, engineRatio);
  const active =
    effectiveRatio <= DAMAGE_SMOKE_THRESHOLD && !wrecked && !destructionActive;
  const severity = active
    ? Math.min(
        1,
        Math.max(
          0.08,
          (DAMAGE_SMOKE_THRESHOLD - effectiveRatio) / DAMAGE_SMOKE_THRESHOLD,
        ),
      )
    : 0;

  useEffect(() => {
    const marker = markerRef.current;
    if (!active || !marker) {
      activeDamageEmitters.delete(unitId);
      return;
    }

    const existing = activeDamageEmitters.get(unitId);
    if (existing) {
      existing.marker = marker;
      existing.severity = severity;
    } else {
      activeDamageEmitters.set(unitId, {
        unitId,
        marker,
        severity,
        smokeAcc: Math.random() * 0.1,
        fireAcc: 0,
        emberAcc: 0,
        hasLastPos: false,
        lastX: 0,
        lastY: 0,
        lastZ: 0,
      });
    }
  }, [active, severity, unitId]);

  useEffect(() => {
    return () => {
      activeDamageEmitters.delete(unitId);
    };
  }, [unitId]);

  return <group ref={markerRef} position={HOOD_SMOKE_POSITION} />;
}

/**
 * Shared GPU-instanced damage smoke + critical engine-fire renderer for ALL
 * damaged vehicles on the battlefield (2 draw calls total regardless of vehicle count).
 */
export function VehicleDamageSmokePoolFx() {
  const { camera } = useThree();
  const smokePool = useMemo(() => new DamageSmokePool(), []);
  const firePool = useMemo(() => new EngineFirePool(), []);
  const emberPool = useMemo(() => new EngineEmberPool(), []);
  const simTimeRef = useRef(0);

  useEffect(() => {
    return () => {
      smokePool.dispose();
      firePool.dispose();
      emberPool.dispose();
    };
  }, [emberPool, firePool, smokePool]);

  useFxEvent("clear", () => {
    smokePool.clear();
    firePool.clear();
    emberPool.clear();
  });

  useGameFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05) * getFailureState().timeScale;
    simTimeRef.current += dt;
    const nowSec = simTimeRef.current;

    smokePool.material.uniforms.uTime.value = nowSec;
    firePool.material.uniforms.uTime.value = nowSec;
    emberPool.material.uniforms.uTime.value = nowSec;

    if (activeDamageEmitters.size === 0 || dt <= 1e-5) return;

    const camX = camera.position.x;
    const camZ = camera.position.z;

    for (const emitter of activeDamageEmitters.values()) {
      emitter.marker.getWorldPosition(WORLD_POS);

      const dx = WORLD_POS.x - camX;
      const dz = WORLD_POS.z - camZ;
      if (dx * dx + dz * dz > MAX_EMIT_DISTANCE_SQ) {
        emitter.hasLastPos = false;
        continue;
      }

      let vx = 0;
      let vz = 0;
      if (emitter.hasLastPos) {
        const rawVx = (WORLD_POS.x - emitter.lastX) / dt;
        const rawVz = (WORLD_POS.z - emitter.lastZ) / dt;
        const speedSq = rawVx * rawVx + rawVz * rawVz;
        // Ignore teleports/respawn jumps (> 50 m/s)
        if (speedSq < 2500) {
          vx = rawVx * 0.42;
          vz = rawVz * 0.42;
        }
      }
      emitter.lastX = WORLD_POS.x;
      emitter.lastY = WORLD_POS.y;
      emitter.lastZ = WORLD_POS.z;
      emitter.hasLastPos = true;

      const sev = emitter.severity;
      emitter.smokeAcc += dt;
      const smokeInterval = 0.16 - sev * 0.095; // 6/s light steam -> 15/s heavy critical oil smoke
      let emitted = 0;
      while (emitter.smokeAcc >= smokeInterval && emitted < 3) {
        emitter.smokeAcc -= smokeInterval;
        emitted += 1;

        const life = 1.65 + sev * 1.45 + Math.random() * 0.65;
        const baseSize = 0.62 + sev * 0.52 + Math.random() * 0.28;
        const tile = Math.floor(Math.random() * 4);
        smokePool.emit(
          WORLD_POS.x + (Math.random() - 0.5) * 0.48,
          WORLD_POS.y + (Math.random() - 0.5) * 0.16,
          WORLD_POS.z + (Math.random() - 0.5) * 0.48,
          vx + (Math.random() - 0.5) * 0.7,
          0.65 + sev * 0.75 + Math.random() * 0.4,
          vz + (Math.random() - 0.5) * 0.7,
          nowSec,
          life,
          baseSize,
          sev,
          Math.random(),
          tile,
        );
      }

      // HP < 25% -> pop 2-3 bright orange ember sparks from the hood periodically
      if (sev >= CRITICAL_EMBER_SEVERITY) {
        const emberStrength =
          (sev - CRITICAL_EMBER_SEVERITY) / (1 - CRITICAL_EMBER_SEVERITY);
        emitter.emberAcc += dt;
        const burstInterval = 0.55 - emberStrength * 0.28;
        if (emitter.emberAcc >= burstInterval) {
          emitter.emberAcc -= burstInterval;
          const popCount = 2 + (Math.random() < 0.5 ? 1 : 0);
          for (let e = 0; e < popCount; e += 1) {
            emberPool.emit(
              WORLD_POS.x + (Math.random() - 0.5) * 0.45,
              WORLD_POS.y + 0.05,
              WORLD_POS.z + (Math.random() - 0.5) * 0.45,
              vx * 0.6 + (Math.random() - 0.5) * 3.2,
              3.2 + Math.random() * 2.8,
              vz * 0.6 + (Math.random() - 0.5) * 3.2,
              nowSec,
              0.45 + Math.random() * 0.35,
              0.85 + Math.random() * 0.7,
              Math.random(),
            );
          }
        }
      }

      if (sev >= CRITICAL_FIRE_SEVERITY) {
        const fireStrength =
          (sev - CRITICAL_FIRE_SEVERITY) / (1 - CRITICAL_FIRE_SEVERITY);
        emitter.fireAcc += dt;
        const fireInterval = 0.14 - fireStrength * 0.07;
        let fireEmitted = 0;
        while (emitter.fireAcc >= fireInterval && fireEmitted < 2) {
          emitter.fireAcc -= fireInterval;
          fireEmitted += 1;

          const life = 0.28 + Math.random() * 0.26;
          const size = 0.72 + fireStrength * 0.55 + Math.random() * 0.28;
          firePool.emit(
            WORLD_POS.x + (Math.random() - 0.5) * 0.52,
            WORLD_POS.y - 0.05,
            WORLD_POS.z + (Math.random() - 0.5) * 0.52,
            vx * 0.8 + (Math.random() - 0.5) * 0.5,
            1.6 + fireStrength * 1.4 + Math.random() * 0.9,
            vz * 0.8 + (Math.random() - 0.5) * 0.5,
            nowSec,
            life,
            size,
            Math.random(),
          );
        }
      }
    }
  }, "vfx");

  return (
    <group name="fx:vehicle-damage-smoke-pool">
      <primitive object={smokePool.mesh} />
      <primitive object={firePool.mesh} />
      <primitive object={emberPool.mesh} />
    </group>
  );
}
