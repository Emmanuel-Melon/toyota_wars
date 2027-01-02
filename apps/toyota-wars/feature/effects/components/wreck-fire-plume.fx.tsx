// apps/toyota-wars/feature/effects/components/wreck-fire-plume.fx.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGameFrame } from "@/render-loop";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { getFailureState } from "@/lib/game/failure-sequence";
import {
  getWreckProfile,
  type WreckBurnProfile,
} from "@/lib/vehicles/wreck-profile";
import { useArenaRuntime } from "@/store/arena/arena-selectors";

const MAX_ACTIVE_BURNS = 12;
const MAX_SMOKE = 480;
const MAX_FIRE = 180;
const MAX_EMBERS = 140;
const FIRE_LIGHT_POOL = 2;

// Consistent desert crosswind shear (drifts smoke columns diagonally)
const WIND_X = 3.4;
const WIND_Z = 1.65;

const SMOLDER_TRANSITION_SEC = 10;

interface ActiveBurn {
  active: boolean;
  unitId: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  anchors: readonly (readonly [number, number, number])[];
  burn: WreckBurnProfile;
  lightColor: THREE.Color;
  seed: number;
  age: number;
  smokeAcc: number;
  fireAcc: number;
  emberAcc: number;
  nextFlareAt: number;
  flareBoost: number;
  anchorCursor: number;
}

const DEFAULT_BURN = getWreckProfile("default").burn;

/**
 * Generates a 2x2 procedural sprite sheet of 4 distinct billowing multi-lobe
 * smoke clouds so plumes look organic and varied across wrecks.
 */
function createBillowingSmokeAtlasTexture(): THREE.CanvasTexture {
  const size = 512;
  const half = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  const tiles: readonly (readonly [number, number, number, number][])[] = [
    [
      [128, 128, 90, 0.72],
      [96, 112, 66, 0.58],
      [158, 118, 68, 0.56],
      [116, 154, 64, 0.5],
      [148, 150, 58, 0.48],
      [124, 94, 54, 0.46],
      [86, 144, 46, 0.34],
    ],
    [
      [124, 132, 86, 0.7],
      [98, 100, 60, 0.58],
      [156, 104, 62, 0.54],
      [90, 148, 58, 0.48],
      [164, 148, 54, 0.46],
      [130, 168, 52, 0.42],
      [128, 86, 46, 0.38],
    ],
    [
      [134, 124, 88, 0.72],
      [92, 124, 64, 0.56],
      [164, 130, 60, 0.52],
      [118, 90, 56, 0.52],
      [146, 162, 58, 0.48],
      [104, 158, 48, 0.4],
      [162, 98, 44, 0.36],
    ],
    [
      [122, 130, 86, 0.72],
      [104, 106, 66, 0.56],
      [158, 114, 62, 0.52],
      [154, 156, 60, 0.48],
      [92, 152, 52, 0.44],
      [134, 94, 52, 0.46],
      [86, 112, 44, 0.34],
    ],
  ];

  for (let t = 0; t < 4; t += 1) {
    const ox = (t % 2) * half;
    const oy = Math.floor(t / 2) * half;
    for (const [cx, cy, r, peak] of tiles[t]) {
      const grad = ctx.createRadialGradient(
        ox + cx,
        oy + cy,
        r * 0.12,
        ox + cx,
        oy + cy,
        r,
      );
      grad.addColorStop(0, `rgba(255,255,255,${peak})`);
      grad.addColorStop(0.55, `rgba(255,255,255,${peak * 0.55})`);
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
  private readonly style = new Float32Array(MAX_SMOKE * 4); // [darkness, underglow, expand, opacity]
  private readonly motion = new Float32Array(MAX_SMOKE * 4); // [windMul, buoyancy, sway, tileIndex]
  private readonly spawnPosAttr: THREE.InstancedBufferAttribute;
  private readonly velAttr: THREE.InstancedBufferAttribute;
  private readonly paramsAttr: THREE.InstancedBufferAttribute;
  private readonly styleAttr: THREE.InstancedBufferAttribute;
  private readonly motionAttr: THREE.InstancedBufferAttribute;
  private cursor = 0;

  constructor() {
    this.texture = createBillowingSmokeAtlasTexture();
    const geo = new THREE.PlaneGeometry(1, 1);

    // Seed spawnTimes far in the past so unused instances start invisible
    for (let i = 0; i < MAX_SMOKE; i += 1) {
      this.params[i * 4] = -9999;
      this.params[i * 4 + 1] = 1;
    }

    this.spawnPosAttr = new THREE.InstancedBufferAttribute(this.spawnPos, 3);
    this.velAttr = new THREE.InstancedBufferAttribute(this.vel, 3);
    this.paramsAttr = new THREE.InstancedBufferAttribute(this.params, 4);
    this.styleAttr = new THREE.InstancedBufferAttribute(this.style, 4);
    this.motionAttr = new THREE.InstancedBufferAttribute(this.motion, 4);
    this.spawnPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.velAttr.setUsage(THREE.DynamicDrawUsage);
    this.paramsAttr.setUsage(THREE.DynamicDrawUsage);
    this.styleAttr.setUsage(THREE.DynamicDrawUsage);
    this.motionAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute("aSpawnPos", this.spawnPosAttr);
    geo.setAttribute("aVel", this.velAttr);
    geo.setAttribute("aParams", this.paramsAttr);
    geo.setAttribute("aStyle", this.styleAttr);
    geo.setAttribute("aMotion", this.motionAttr);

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
        attribute vec4 aStyle;  // x: darkness, y: underglow, z: expand, w: opacity
        attribute vec4 aMotion; // x: windMul, y: buoyancy, z: sway, w: tileIndex

        uniform float uTime;
        uniform vec2 uWind;

        varying vec2 vAtlasUv;
        varying vec2 vLocalUv;
        varying float vAgeNorm;
        varying vec4 vStyle;

        void main() {
          float age = uTime - aParams.x;
          float life = max(aParams.y, 0.001);
          float t = age / life;
          vAgeNorm = t;
          vLocalUv = uv;
          vStyle = aStyle;

          float tile = floor(aMotion.w + 0.5);
          float col = mod(tile, 2.0);
          float row = floor(tile * 0.5);
          vAtlasUv = (uv + vec2(col, row)) * 0.5;

          if (age < 0.0 || t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          // Per-burn thermal buoyancy + altitude-amplified desert crosswind shear
          float rise = aVel.y * age + aMotion.y * age * age;
          float windFactor = (age + 0.055 * age * age) * aMotion.x;
          float sway = sin(age * 1.35 + aParams.w * 6.2831) * (0.35 + t * 2.1) * aMotion.z;
          float swayZ = cos(age * 1.1 + aParams.w * 12.566) * (0.3 + t * 1.8) * aMotion.z;

          vec3 worldCenter = aSpawnPos + vec3(
            aVel.x * age + uWind.x * windFactor + sway,
            rise,
            aVel.z * age + uWind.y * windFactor + swayZ
          );

          // Expansion scales per archetype (tight engine vent vs towering oil billow)
          float size = aParams.z * mix(1.0, aStyle.z, pow(t, 0.72));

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

        varying vec2 vAtlasUv;
        varying vec2 vLocalUv;
        varying float vAgeNorm;
        varying vec4 vStyle;

        void main() {
          if (vAgeNorm < 0.0 || vAgeNorm >= 1.0) discard;
          float mask = texture2D(uMap, vAtlasUv).a;
          if (mask < 0.02) discard;

          float fadeIn = smoothstep(0.0, 0.09, vAgeNorm);
          float fadeOut = 1.0 - smoothstep(0.54, 1.0, vAgeNorm);
          float alpha = mask * fadeIn * fadeOut * vStyle.w;
          if (alpha < 0.01) discard;

          // 0.0 = dusty pale ash/steam, 0.5 = weathered charcoal gray, 1.0 = heavy oil soot
          vec3 paleBase = mix(vec3(0.42, 0.40, 0.37), vec3(0.56, 0.53, 0.49), smoothstep(0.2, 0.9, vAgeNorm));
          vec3 midBase  = mix(vec3(0.15, 0.145, 0.14), vec3(0.26, 0.245, 0.23), smoothstep(0.2, 0.95, vAgeNorm));
          vec3 sootBase = mix(vec3(0.04, 0.036, 0.034), vec3(0.105, 0.095, 0.09), smoothstep(0.25, 0.95, vAgeNorm));

          float d = clamp(vStyle.x, 0.0, 1.0);
          vec3 smokeCol = d < 0.5
            ? mix(paleBase, midBase, d * 2.0)
            : mix(midBase, sootBase, (d - 0.5) * 2.0);

          // Optional fiery underglow right above active flames
          float fireGlow = (1.0 - smoothstep(0.02, 0.20, vAgeNorm)) * (1.0 - vLocalUv.y * 0.72) * vStyle.y;
          vec3 col = mix(smokeCol, vec3(0.98, 0.36, 0.06), clamp(fireGlow * 0.68, 0.0, 0.85));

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
    darkness: number,
    underglow: number,
    expand: number,
    opacity: number,
    windMul: number,
    buoyancy: number,
    sway: number,
    tileIndex: number,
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

    this.style[p4] = darkness;
    this.style[p4 + 1] = underglow;
    this.style[p4 + 2] = expand;
    this.style[p4 + 3] = opacity;

    this.motion[p4] = windMul;
    this.motion[p4 + 1] = buoyancy;
    this.motion[p4 + 2] = sway;
    this.motion[p4 + 3] = tileIndex;

    this.spawnPosAttr.addUpdateRange(p3, 3);
    this.velAttr.addUpdateRange(p3, 3);
    this.paramsAttr.addUpdateRange(p4, 4);
    this.styleAttr.addUpdateRange(p4, 4);
    this.motionAttr.addUpdateRange(p4, 4);
    this.spawnPosAttr.needsUpdate = true;
    this.velAttr.needsUpdate = true;
    this.paramsAttr.needsUpdate = true;
    this.styleAttr.needsUpdate = true;
    this.motionAttr.needsUpdate = true;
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
  private readonly style = new Float32Array(MAX_FIRE * 4); // [heat, aspect, intensity, windLean]
  private readonly spawnPosAttr: THREE.InstancedBufferAttribute;
  private readonly velAttr: THREE.InstancedBufferAttribute;
  private readonly paramsAttr: THREE.InstancedBufferAttribute;
  private readonly styleAttr: THREE.InstancedBufferAttribute;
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
    this.styleAttr = new THREE.InstancedBufferAttribute(this.style, 4);
    this.spawnPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.velAttr.setUsage(THREE.DynamicDrawUsage);
    this.paramsAttr.setUsage(THREE.DynamicDrawUsage);
    this.styleAttr.setUsage(THREE.DynamicDrawUsage);

    geo.setAttribute("aSpawnPos", this.spawnPosAttr);
    geo.setAttribute("aVel", this.velAttr);
    geo.setAttribute("aParams", this.paramsAttr);
    geo.setAttribute("aStyle", this.styleAttr);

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
        attribute vec4 aStyle;  // x: heat, y: aspect, z: intensity, w: windLean

        uniform float uTime;
        uniform vec2 uWind;

        varying vec2 vUv;
        varying float vAgeNorm;
        varying vec3 vStyle;

        void main() {
          float age = uTime - aParams.x;
          float life = max(aParams.y, 0.001);
          float t = age / life;
          vAgeNorm = t;
          vUv = uv;
          vStyle = aStyle.xyz;

          if (age < 0.0 || t >= 1.0) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            return;
          }

          float flicker = sin(age * 16.0 + aParams.w * 25.0) * 0.14;
          vec3 worldCenter = aSpawnPos + vec3(
            aVel.x * age + uWind.x * age * age * aStyle.w + flicker,
            aVel.y * age,
            aVel.z * age + uWind.y * age * age * aStyle.w
          );

          // Swells quickly then tapers at flame tips, stretched by archetype aspect
          float widthScale = aParams.z * (0.75 + 0.55 * sin(t * 3.14159));
          float heightScale = aParams.z * aStyle.y * (0.85 + 0.65 * t);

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
        varying vec3 vStyle; // x: heat, y: aspect, z: intensity

        void main() {
          if (vAgeNorm < 0.0 || vAgeNorm >= 1.0) discard;
          float mask = texture2D(uMap, vUv).a;
          if (mask < 0.02) discard;

          float fade = smoothstep(0.0, 0.12, vAgeNorm) * (1.0 - smoothstep(0.35, 1.0, vAgeNorm));
          float alpha = mask * fade * 0.92;
          if (alpha < 0.01) discard;

          // HDR flame palette interpolated by per-burn heat:
          // 0.0 = deep crimson smolder, 0.5 = classic diesel orange, 1.0 = white-yellow cook-off
          float h = clamp(vStyle.x, 0.0, 1.0);
          vec3 coolCore = vec3(2.2, 0.72, 0.12);
          vec3 midCore  = vec3(3.3, 2.05, 0.58);
          vec3 hotCore  = vec3(4.4, 3.55, 1.75);

          vec3 coolMid  = vec3(1.5, 0.28, 0.04);
          vec3 midMid   = vec3(2.55, 0.85, 0.10);
          vec3 hotMid   = vec3(3.2, 1.55, 0.25);

          vec3 coolTip  = vec3(0.68, 0.07, 0.01);
          vec3 midTip   = vec3(1.12, 0.17, 0.02);
          vec3 hotTip   = vec3(1.45, 0.34, 0.05);

          vec3 core = h < 0.5 ? mix(coolCore, midCore, h * 2.0) : mix(midCore, hotCore, (h - 0.5) * 2.0);
          vec3 mid  = h < 0.5 ? mix(coolMid, midMid, h * 2.0)   : mix(midMid, hotMid, (h - 0.5) * 2.0);
          vec3 tip  = h < 0.5 ? mix(coolTip, midTip, h * 2.0)   : mix(midTip, hotTip, (h - 0.5) * 2.0);

          float grad = clamp(vAgeNorm * 1.15 + vUv.y * 0.45, 0.0, 1.0);
          vec3 col = grad < 0.45
            ? mix(core, mid, grad / 0.45)
            : mix(mid, tip, (grad - 0.45) / 0.55);

          col *= vStyle.z;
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
    heat: number,
    aspect: number,
    intensity: number,
    windLean: number,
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

    this.style[p4] = heat;
    this.style[p4 + 1] = aspect;
    this.style[p4 + 2] = intensity;
    this.style[p4 + 3] = windLean;

    this.spawnPosAttr.addUpdateRange(p3, 3);
    this.velAttr.addUpdateRange(p3, 3);
    this.paramsAttr.addUpdateRange(p4, 4);
    this.styleAttr.addUpdateRange(p4, 4);
    this.spawnPosAttr.needsUpdate = true;
    this.velAttr.needsUpdate = true;
    this.paramsAttr.needsUpdate = true;
    this.styleAttr.needsUpdate = true;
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

class WreckEmberPool {
  readonly mesh: THREE.InstancedMesh;
  readonly material: THREE.ShaderMaterial;

  private readonly spawnPos = new Float32Array(MAX_EMBERS * 3);
  private readonly vel = new Float32Array(MAX_EMBERS * 3);
  private readonly params = new Float32Array(MAX_EMBERS * 4); // [spawnTime, life, size, seed]
  private readonly spawnPosAttr: THREE.InstancedBufferAttribute;
  private readonly velAttr: THREE.InstancedBufferAttribute;
  private readonly paramsAttr: THREE.InstancedBufferAttribute;
  private cursor = 0;

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1);

    for (let i = 0; i < MAX_EMBERS; i += 1) {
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
        uWind: { value: new THREE.Vector2(WIND_X * 0.7, WIND_Z * 0.7) },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aSpawnPos;
        attribute vec3 aVel;
        attribute vec4 aParams; // x: spawnTime, y: life, z: size, w: seed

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

          // Rising cinders carried by thermal updraft, wind shear, and turbulent curl
          float drag = 0.85;
          float travel = (1.0 - exp(-drag * age)) / drag;
          float curlX = sin(age * 4.5 + aParams.w * 25.0) * (0.25 + t * 0.9);
          float curlZ = cos(age * 3.9 + aParams.w * 19.0) * (0.25 + t * 0.9);

          vec3 worldCenter = aSpawnPos + vec3(
            aVel.x * travel + uWind.x * age + curlX,
            aVel.y * travel + 0.65 * age,
            aVel.z * travel + uWind.y * age + curlZ
          );

          float size = aParams.z * (1.0 - t * 0.55);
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
        varying float vSeed;

        void main() {
          if (vAgeNorm < 0.0 || vAgeNorm >= 1.0) discard;
          float d = length(vUv - 0.5);
          float glow = smoothstep(0.5, 0.05, d);
          float twinkle = 0.72 + 0.28 * sin(vAgeNorm * 24.0 + vSeed * 40.0);
          float alpha = glow * (1.0 - smoothstep(0.45, 1.0, vAgeNorm)) * twinkle;
          if (alpha < 0.01) discard;

          vec3 col = mix(vec3(4.2, 2.4, 0.55), vec3(2.4, 0.48, 0.05), vAgeNorm);
          gl_FragColor = vec4(col * alpha, alpha);
        }
      `,
    });

    this.mesh = new THREE.InstancedMesh(geo, this.material, MAX_EMBERS);
    this.mesh.name = "fx:wreck-fire-embers";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;

    const identity = new THREE.Matrix4();
    for (let i = 0; i < MAX_EMBERS; i += 1) {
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
    this.cursor = (this.cursor + 1) % MAX_EMBERS;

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
    for (let i = 0; i < MAX_EMBERS; i += 1) {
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

function getSmolderBlend(age: number, roarDurationSec: number): number {
  if (age <= roarDurationSec) return 0;
  return Math.min(1, (age - roarDurationSec) / SMOLDER_TRANSITION_SEC);
}

function getPulseMultiplier(burn: ActiveBurn): number {
  const b = burn.burn;
  if (b.pulseDepth <= 0 || b.pulseRateHz <= 0) return 1;
  const wave =
    0.5 + 0.5 * Math.sin(burn.age * b.pulseRateHz * Math.PI * 2 + burn.seed * 18);
  return 1 - b.pulseDepth + b.pulseDepth * wave;
}

/**
 * Pooled GPU-instanced burn variations (towering black oil infernos, low
 * smoldering hulks, sparking ammo cook-offs, focused engine vents, pale ash
 * steamers, and guttering ember fires) in 3 draw calls + 2 pooled PointLights.
 */
export function WreckFirePlumeFx() {
  const { camera } = useThree();
  const arena = useArenaRuntime();
  const smokePool = useMemo(() => new SmokePlumePool(), []);
  const firePool = useMemo(() => new RoaringFirePool(), []);
  const emberPool = useMemo(() => new WreckEmberPool(), []);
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
      burn: DEFAULT_BURN,
      lightColor: new THREE.Color(DEFAULT_BURN.lightColor),
      seed: 0,
      age: 0,
      smokeAcc: 0,
      fireAcc: 0,
      emberAcc: 0,
      nextFlareAt: Infinity,
      flareBoost: 0,
      anchorCursor: 0,
    })),
  );

  useEffect(() => {
    return () => {
      smokePool.dispose();
      firePool.dispose();
      emberPool.dispose();
    };
  }, [emberPool, firePool, smokePool]);

  const pickAnchor = (burn: ActiveBurn): readonly [number, number, number] => {
    const count = Math.min(burn.anchors.length, burn.burn.activeAnchorCount);
    const idx = count <= 1 ? 0 : burn.anchorCursor % count;
    burn.anchorCursor += 1;
    return burn.anchors[idx];
  };

  const emitSmokeForBurn = (burn: ActiveBurn, nowSec: number, preAge = 0) => {
    const b = burn.burn;
    const anchor = pickAnchor(burn);
    const cos = Math.cos(burn.heading);
    const sin = Math.sin(burn.heading);
    const jitter = b.activeAnchorCount === 1 ? 0.55 : 0.9;
    const wx =
      burn.x +
      anchor[0] * cos +
      anchor[2] * sin +
      (Math.random() - 0.5) * jitter;
    const wy = burn.y + anchor[1] + 0.5;
    const wz =
      burn.z -
      anchor[0] * sin +
      anchor[2] * cos +
      (Math.random() - 0.5) * jitter;

    const smolderT = getSmolderBlend(burn.age, b.roarDurationSec);
    const smokeFactor = THREE.MathUtils.lerp(1, b.smolderSmokeFactor, smolderT);
    const fireFactor = THREE.MathUtils.lerp(1, b.smolderFireFactor, smolderT);
    const pulse = getPulseMultiplier(burn);

    const life = b.smokeLifeSec * (0.82 + Math.random() * 0.36);
    const vy = b.smokeRiseSpeed * (0.82 + Math.random() * 0.36) * smokeFactor;
    const baseSize =
      b.smokeBaseSize * (0.82 + Math.random() * 0.36) * smokeFactor;
    const underglow =
      b.smokeUnderglow *
      fireFactor *
      (0.75 + 0.25 * pulse + burn.flareBoost * 0.45);
    const tile = Math.floor(Math.random() * 4);

    smokePool.emit(
      wx,
      wy,
      wz,
      (Math.random() - 0.5) * 0.65,
      vy,
      (Math.random() - 0.5) * 0.65,
      nowSec - preAge,
      life,
      baseSize,
      Math.random(),
      b.smokeDarkness,
      underglow,
      b.smokeExpand,
      b.smokeOpacity * (0.88 + Math.random() * 0.14),
      b.smokeWindMul,
      b.smokeBuoyancy,
      b.smokeSway,
      tile,
    );
  };

  const emitFireForBurn = (
    burn: ActiveBurn,
    nowSec: number,
    flareScale = 1,
  ) => {
    const b = burn.burn;
    if (b.fireIntensity <= 0 || b.fireSize <= 0) return;

    const smolderT = getSmolderBlend(burn.age, b.roarDurationSec);
    const fireFactor = THREE.MathUtils.lerp(1, b.smolderFireFactor, smolderT);
    if (fireFactor <= 0.02) return;

    const anchor = pickAnchor(burn);
    const cos = Math.cos(burn.heading);
    const sin = Math.sin(burn.heading);
    const spread = b.activeAnchorCount === 1 ? 0.65 : 1.05;
    const wx =
      burn.x +
      anchor[0] * cos +
      anchor[2] * sin +
      (Math.random() - 0.5) * spread;
    const wy = burn.y + anchor[1] * 0.62;
    const wz =
      burn.z -
      anchor[0] * sin +
      anchor[2] * cos +
      (Math.random() - 0.5) * spread;

    const pulse = getPulseMultiplier(burn);
    const scale = fireFactor * pulse * flareScale;
    const life = b.fireLifeSec * (0.75 + Math.random() * 0.5);
    const vy = b.fireRiseSpeed * (0.78 + Math.random() * 0.45) * scale;
    const size = b.fireSize * (0.75 + Math.random() * 0.5) * scale;
    const heat = Math.min(1, b.fireHeat + (flareScale - 1) * 0.35);
    const intensity = b.fireIntensity * (0.7 + 0.3 * pulse) * flareScale;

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
      heat,
      b.fireAspect * (flareScale > 1 ? 1.18 : 1),
      intensity,
      b.fireWindLean,
    );
  };

  const emitEmberForBurn = (
    burn: ActiveBurn,
    nowSec: number,
    burstBoost = 1,
  ) => {
    const b = burn.burn;
    if (b.emberEmitIntervalSec <= 0) return;

    const anchor = pickAnchor(burn);
    const cos = Math.cos(burn.heading);
    const sin = Math.sin(burn.heading);
    const wx =
      burn.x +
      anchor[0] * cos +
      anchor[2] * sin +
      (Math.random() - 0.5) * 0.8;
    const wy = burn.y + anchor[1] + 0.3;
    const wz =
      burn.z -
      anchor[0] * sin +
      anchor[2] * cos +
      (Math.random() - 0.5) * 0.8;

    const angle = Math.random() * Math.PI * 2;
    const lateral = (0.4 + Math.random() * 1.6) * burstBoost;
    const vy = b.emberSpeed * (0.65 + Math.random() * 0.75) * burstBoost;
    const life = (1.3 + Math.random() * 1.6) * (burstBoost > 1 ? 0.9 : 1);
    const size = b.emberSize * (0.75 + Math.random() * 0.6);

    emberPool.emit(
      wx,
      wy,
      wz,
      Math.cos(angle) * lateral,
      vy,
      Math.sin(angle) * lateral,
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
    const b = profile.burn;
    const groundY = arena.terrain.getHeight(event.position.x, event.position.z);

    slot.active = true;
    slot.unitId = event.unitId;
    slot.x = event.position.x;
    slot.y = groundY;
    slot.z = event.position.z;
    slot.heading = event.heading ?? 0;
    slot.anchors = profile.fireAnchors;
    slot.burn = b;
    slot.lightColor.set(b.lightColor);
    slot.seed = profile.seed;
    slot.age = 0;
    slot.smokeAcc = 0;
    slot.fireAcc = 0;
    slot.emberAcc = 0;
    slot.flareBoost = 0;
    slot.nextFlareAt =
      b.flareIntervalSec > 0
        ? b.flareIntervalSec * (0.45 + Math.random() * 0.65)
        : Infinity;
    slot.anchorCursor = 0;

    // Immediate ignition burst tailored to the wreck's burn archetype
    const nowSec = simTimeRef.current;
    const initialFires =
      b.fireIntensity <= 0 ? 0 : b.fireIntensity < 0.5 ? 2 : 6;
    for (let i = 0; i < initialFires; i += 1) {
      emitFireForBurn(slot, nowSec);
    }
    const initialSmokes = b.smokeOpacity < 0.55 ? 3 : 5;
    for (let i = 0; i < initialSmokes; i += 1) {
      emitSmokeForBurn(slot, nowSec, i * 0.24);
    }
    if (b.emberEmitIntervalSec > 0) {
      const initialEmbers = b.archetype === "ammo_cookoff" ? 10 : 4;
      for (let i = 0; i < initialEmbers; i += 1) {
        emitEmberForBurn(slot, nowSec, 1.3);
      }
    }
  });

  useFxEvent("clear", () => {
    const burns = burnsRef.current;
    for (let i = 0; i < burns.length; i += 1) {
      burns[i].active = false;
    }
    smokePool.clear();
    firePool.clear();
    emberPool.clear();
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
    emberPool.material.uniforms.uTime.value = nowSec;

    const burns = burnsRef.current;

    // Track 2 closest lit burning wrecks for dynamic flickering firelight
    let near0: ActiveBurn | null = null;
    let near1: ActiveBurn | null = null;
    let dist0 = Infinity;
    let dist1 = Infinity;

    for (let i = 0; i < burns.length; i += 1) {
      const burn = burns[i];
      if (!burn.active) continue;

      const b = burn.burn;
      burn.age += dt;
      burn.flareBoost = Math.max(0, burn.flareBoost - dt * 1.45);

      const smolderT = getSmolderBlend(burn.age, b.roarDurationSec);
      const fireFactor = THREE.MathUtils.lerp(1, b.smolderFireFactor, smolderT);

      // Periodic ammo cook-off / fuel pop flare-ups while still actively burning
      if (
        b.flareIntervalSec > 0 &&
        burn.age >= burn.nextFlareAt &&
        smolderT < 0.85
      ) {
        burn.nextFlareAt =
          burn.age + b.flareIntervalSec * (0.65 + Math.random() * 0.75);
        burn.flareBoost = b.flareStrength;
        const flareFlames = b.flareStrength >= 0.8 ? 5 : 3;
        for (let f = 0; f < flareFlames; f += 1) {
          emitFireForBurn(burn, nowSec, 1 + b.flareStrength * 0.55);
        }
        const flareSparks = b.flareStrength >= 0.8 ? 10 : 5;
        for (let s = 0; s < flareSparks; s += 1) {
          emitEmberForBurn(burn, nowSec, 1.45 + b.flareStrength * 0.5);
        }
      }

      burn.smokeAcc += dt;
      const smokeStep =
        b.smokeEmitIntervalSec /
        THREE.MathUtils.lerp(1, b.smolderSmokeFactor, smolderT);
      while (burn.smokeAcc >= smokeStep) {
        burn.smokeAcc -= smokeStep;
        emitSmokeForBurn(burn, nowSec);
      }

      if (b.fireIntensity > 0 && fireFactor > 0.02) {
        burn.fireAcc += dt;
        const fireStep =
          b.fireEmitIntervalSec * THREE.MathUtils.lerp(1, 1.55, smolderT);
        while (burn.fireAcc >= fireStep) {
          burn.fireAcc -= fireStep;
          emitFireForBurn(burn, nowSec);
        }
      }

      if (b.emberEmitIntervalSec > 0 && fireFactor > 0.05) {
        burn.emberAcc += dt;
        const emberStep =
          b.emberEmitIntervalSec * THREE.MathUtils.lerp(1, 1.8, smolderT);
        while (burn.emberAcc >= emberStep) {
          burn.emberAcc -= emberStep;
          emitEmberForBurn(burn, nowSec);
        }
      }

      if (b.lightIntensity > 0 && fireFactor > 0.02) {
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
      const b = burn.burn;
      const smolderT = getSmolderBlend(burn.age, b.roarDurationSec);
      const fireFactor = THREE.MathUtils.lerp(1, b.smolderFireFactor, smolderT);
      const pulse = getPulseMultiplier(burn);
      const flicker =
        0.78 +
        0.22 * Math.sin(nowSec * 15.0 + burn.seed * 30.0) +
        0.12 * Math.sin(nowSec * 27.0 + burn.seed * 11.0);
      light.color.copy(burn.lightColor);
      light.position.set(burn.x, burn.y + 2.2, burn.z);
      light.intensity =
        b.lightIntensity *
        flicker *
        fireFactor *
        pulse *
        (1 + burn.flareBoost * 0.75);
    }
  }, "vfx");

  return (
    <group name="fx:wreck-fire-plumes">
      <primitive object={smokePool.mesh} />
      <primitive object={firePool.mesh} />
      <primitive object={emberPool.mesh} />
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
