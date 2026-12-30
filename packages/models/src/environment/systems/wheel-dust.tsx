// packages/models/src/environment/systems/wheel-dust.tsx
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { TerrainSampler, WheelEmitter } from "../types";

const MAX_PARTICLES = 360;
const SPAWN_DISTANCE_METERS = 0.78;
const MAX_SPAWNS_PER_FRAME = 12;

type WheelTracker = {
  x: number;
  z: number;
  accum: number;
};

/**
 * Procedural 2x2 soft billowing dust sprite sheet (128x128) so adjacent puffs
 * have distinct organic silhouettes instead of identical radial circles.
 */
function makeDustAtlas(): THREE.CanvasTexture {
  const size = 128;
  const half = size / 2;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, size, size);
    const cells: ReadonlyArray<
      ReadonlyArray<readonly [number, number, number, number]>
    > = [
      [
        [0, 0, 26, 0.78],
        [-9, -5, 18, 0.55],
        [10, 4, 17, 0.52],
        [2, -10, 15, 0.45],
      ],
      [
        [0, 0, 25, 0.75],
        [8, -7, 19, 0.58],
        [-10, 6, 17, 0.5],
        [-4, -10, 14, 0.42],
      ],
      [
        [0, 0, 26, 0.8],
        [-8, 7, 18, 0.55],
        [9, 5, 16, 0.52],
        [6, -9, 15, 0.46],
      ],
      [
        [0, 0, 24, 0.76],
        [-10, -2, 18, 0.54],
        [7, -8, 17, 0.5],
        [8, 8, 16, 0.48],
      ],
    ];

    for (let cell = 0; cell < 4; cell++) {
      const cx = (cell % 2) * half + half * 0.5;
      const cy = Math.floor(cell / 2) * half + half * 0.5;
      for (const [ox, oy, r, alpha] of cells[cell]) {
        const g = ctx.createRadialGradient(
          cx + ox,
          cy + oy,
          0,
          cx + ox,
          cy + oy,
          r,
        );
        g.addColorStop(0, `rgba(255,255,255,${alpha})`);
        g.addColorStop(0.55, `rgba(255,255,255,${alpha * 0.48})`);
        g.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = g;
        ctx.fillRect((cell % 2) * half, Math.floor(cell / 2) * half, half, half);
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

const DUST_VERTEX_SHADER = /* glsl */ `
  #include <fog_pars_vertex>

  attribute vec3 aSpawnPos;
  attribute vec3 aVelocity;
  attribute float aSpawnTime;
  attribute vec4 aSeed;

  uniform float uTime;
  uniform vec3 uSunDir;

  varying vec2 vUv;
  varying float vAlpha;
  varying float vSunFactor;
  varying float vHeightShade;

  void main() {
    float age = uTime - aSpawnTime;
    float life = aSeed.z;

    if (age < 0.0 || age >= life || life <= 0.001) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      vUv = vec2(0.0);
      vAlpha = 0.0;
      vSunFactor = 0.0;
      vHeightShade = 0.5;
      #ifdef USE_FOG
        vFogDepth = 0.0;
      #endif
      return;
    }

    float t = age / life;
    float drag = 1.65;
    float dragIntegral = (1.0 - exp(-drag * age)) / drag;

    // Closed-form GPU advection: exponential drag + gentle thermal uplift
    vec3 worldCenter = aSpawnPos + aVelocity * dragIntegral;
    worldCenter.y += (0.55 + aSeed.w * 0.35) * age * (1.0 - 0.35 * t);

    float quadSize = mix(aSeed.x, aSeed.y, pow(t, 0.72));

    // Rotate quad corners slowly in billboard plane
    float angle = aSeed.w * 6.2831853 + (aSeed.w > 0.5 ? 0.65 : -0.65) * age;
    float ca = cos(angle);
    float sa = sin(angle);
    vec2 rotated = vec2(
      position.x * ca - position.y * sa,
      position.x * sa + position.y * ca
    ) * quadSize;

    // Camera-facing billboard basis extracted from viewMatrix
    vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 worldPos = worldCenter + camRight * rotated.x + camUp * rotated.y;

    vec4 mvPosition = viewMatrix * vec4(worldPos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    // Select one of the 4 puffs in the 2x2 atlas
    float cell = floor(fract(aSeed.w * 17.31) * 4.0);
    vec2 cellOffset = vec2(mod(cell, 2.0), floor(cell * 0.5)) * 0.5;
    vUv = uv * 0.5 + cellOffset;

    // Soft fade-in, exponential fade-out, and near-camera overdraw guard
    float fadeIn = smoothstep(0.0, 0.14, t);
    float fadeOut = (1.0 - t) * (1.0 - t);
    float viewDist = -mvPosition.z;
    float nearGuard = smoothstep(2.2, 5.2, viewDist);
    float baseOpacity = 0.24 + fract(aSeed.w * 7.13) * 0.16;
    vAlpha = fadeIn * fadeOut * nearGuard * baseOpacity;

    // Backlit forward-scatter factor toward the sun + subtle top-to-bottom shading
    vec3 viewDir = normalize(worldCenter - cameraPosition);
    vSunFactor = clamp(dot(viewDir, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0);
    vHeightShade = clamp(position.y + 0.5, 0.0, 1.0);

    #include <fog_vertex>
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  #include <fog_pars_fragment>

  uniform sampler2D uMap;
  uniform vec3 uShadowColor;
  uniform vec3 uSunlitColor;

  varying vec2 vUv;
  varying float vAlpha;
  varying float vSunFactor;
  varying float vHeightShade;

  void main() {
    if (vAlpha < 0.005) discard;
    float mask = texture2D(uMap, vUv).a;
    float alpha = mask * vAlpha;
    if (alpha < 0.008) discard;

    // Mix shadowed dusty brown with warm backlit golden-ochre rim
    float lightMix = clamp(vSunFactor * 0.68 + vHeightShade * 0.32, 0.0, 1.0);
    vec3 color = mix(uShadowColor, uSunlitColor, smoothstep(0.15, 0.92, lightMix));

    gl_FragColor = vec4(color, alpha);
    #include <fog_fragment>
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function flagSlice(
  attr: THREE.InstancedBufferAttribute,
  start: number,
  written: number,
  maxCount: number,
): void {
  const itemSize = attr.itemSize;
  attr.clearUpdateRanges();
  if (written >= maxCount) {
    attr.addUpdateRange(0, maxCount * itemSize);
  } else if (start + written <= maxCount) {
    attr.addUpdateRange(start * itemSize, written * itemSize);
  } else {
    const firstLen = maxCount - start;
    const wrapLen = written - firstLen;
    attr.addUpdateRange(start * itemSize, firstLen * itemSize);
    attr.addUpdateRange(0, wrapLen * itemSize);
  }
  attr.needsUpdate = true;
}

export function WheelDust({
  getEmitters,
  terrain,
  sunDirection = [18, 6.8, -12],
  shadowColor = "#7a5b40",
  sunlitColor = "#e8b57c",
}: {
  getEmitters: () => WheelEmitter[];
  terrain: TerrainSampler;
  sunDirection?: readonly [number, number, number];
  shadowColor?: string;
  sunlitColor?: string;
}) {
  const { geometry, spawnPosAttr, velocityAttr, spawnTimeAttr, seedAttr } =
    useMemo(() => {
      const quad = new THREE.PlaneGeometry(1, 1);
      const geo = new THREE.InstancedBufferGeometry();
      geo.index = quad.index;
      geo.attributes.position = quad.attributes.position;
      geo.attributes.uv = quad.attributes.uv;
      quad.dispose();

      const spawnPos = new THREE.InstancedBufferAttribute(
        new Float32Array(MAX_PARTICLES * 3),
        3,
      );
      const velocity = new THREE.InstancedBufferAttribute(
        new Float32Array(MAX_PARTICLES * 3),
        3,
      );
      const spawnTime = new THREE.InstancedBufferAttribute(
        new Float32Array(MAX_PARTICLES).fill(-1e6),
        1,
      );
      const seed = new THREE.InstancedBufferAttribute(
        new Float32Array(MAX_PARTICLES * 4),
        4,
      );

      for (const attr of [spawnPos, velocity, spawnTime, seed]) {
        attr.setUsage(THREE.DynamicDrawUsage);
      }

      geo.setAttribute("aSpawnPos", spawnPos);
      geo.setAttribute("aVelocity", velocity);
      geo.setAttribute("aSpawnTime", spawnTime);
      geo.setAttribute("aSeed", seed);
      geo.instanceCount = 0;
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);

      return {
        geometry: geo,
        spawnPosAttr: spawnPos,
        velocityAttr: velocity,
        spawnTimeAttr: spawnTime,
        seedAttr: seed,
      };
    }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: true,
        uniforms: THREE.UniformsUtils.merge([
          THREE.UniformsLib.fog,
          {
            uTime: { value: 0 },
            uMap: { value: makeDustAtlas() },
            uSunDir: {
              value: new THREE.Vector3(
                sunDirection[0],
                sunDirection[1],
                sunDirection[2],
              ).normalize(),
            },
            uShadowColor: { value: new THREE.Color(shadowColor) },
            uSunlitColor: { value: new THREE.Color(sunlitColor) },
          },
        ]),
        vertexShader: DUST_VERTEX_SHADER,
        fragmentShader: DUST_FRAGMENT_SHADER,
      }),
    // Uniforms updated imperatively below to avoid ShaderMaterial recompilation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    material.uniforms.uSunDir.value
      .set(sunDirection[0], sunDirection[1], sunDirection[2])
      .normalize();
    material.uniforms.uShadowColor.value.set(shadowColor);
    material.uniforms.uSunlitColor.value.set(sunlitColor);
  }, [material, shadowColor, sunDirection, sunlitColor]);

  const state = useMemo(
    () => ({
      cursor: 0,
      activeCount: 0,
      elapsed: 0,
      trackers: new Map<string, WheelTracker>(),
      seenKeys: new Set<string>(),
    }),
    [],
  );

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    state.elapsed += dt;
    material.uniforms.uTime.value = state.elapsed;

    const emitters = getEmitters();
    state.seenKeys.clear();

    const firstIndex = state.cursor;
    let written = 0;

    const spawnPosArr = spawnPosAttr.array as Float32Array;
    const velocityArr = velocityAttr.array as Float32Array;
    const spawnTimeArr = spawnTimeAttr.array as Float32Array;
    const seedArr = seedAttr.array as Float32Array;

    for (let i = 0; i < emitters.length && written < MAX_SPAWNS_PER_FRAME; i++) {
      const emitter = emitters[i];
      if (!emitter || emitter.strength <= 0) continue;

      const key =
        emitter.vehicleId && emitter.wheelId
          ? `${emitter.vehicleId}:${emitter.wheelId}`
          : String(i);
      state.seenKeys.add(key);

      let tracker = state.trackers.get(key);
      if (!tracker) {
        tracker = { x: emitter.x, z: emitter.z, accum: 0 };
        state.trackers.set(key, tracker);
        continue;
      }

      const dx = emitter.x - tracker.x;
      const dz = emitter.z - tracker.z;
      const dist = Math.hypot(dx, dz);
      tracker.x = emitter.x;
      tracker.z = emitter.z;

      // Ignore teleport jumps (e.g. mission reset / vehicle switch)
      if (dist > 12) {
        tracker.accum = 0;
        continue;
      }

      // Scale spawn cadence by surface strength (off-road sand = 1.0, packed road = 0.12)
      tracker.accum += dist * emitter.strength;

      while (
        tracker.accum >= SPAWN_DISTANCE_METERS &&
        written < MAX_SPAWNS_PER_FRAME
      ) {
        tracker.accum -= SPAWN_DISTANCE_METERS;

        const idx = state.cursor;
        const p3 = idx * 3;
        const p4 = idx * 4;

        const jitterX = (Math.random() - 0.5) * 0.45;
        const jitterZ = (Math.random() - 0.5) * 0.45;
        const sx = emitter.x + jitterX;
        const sz = emitter.z + jitterZ;
        const sy = terrain.getHeight(sx, sz) + 0.18;

        const speedFactor = Math.min(1.6, emitter.speed / 12);

        spawnPosArr[p3] = sx;
        spawnPosArr[p3 + 1] = sy;
        spawnPosArr[p3 + 2] = sz;

        // Kick dust slightly back opposite travel direction + lateral spread
        velocityArr[p3] =
          -emitter.dirX * (1.2 + speedFactor * 1.4) + (Math.random() - 0.5) * 1.3;
        velocityArr[p3 + 1] = 0.65 + Math.random() * 0.85 + speedFactor * 0.3;
        velocityArr[p3 + 2] =
          -emitter.dirZ * (1.2 + speedFactor * 1.4) + (Math.random() - 0.5) * 1.3;

        spawnTimeArr[idx] = state.elapsed;

        const baseSize = 0.42 + Math.random() * 0.24;
        const maxSize = 1.55 + Math.random() * 0.55 + speedFactor * 0.22;
        const life = 1.05 + Math.random() * 0.75;
        seedArr[p4] = baseSize;
        seedArr[p4 + 1] = maxSize;
        seedArr[p4 + 2] = life;
        seedArr[p4 + 3] = Math.random();

        state.cursor = (idx + 1) % MAX_PARTICLES;
        if (state.activeCount < MAX_PARTICLES) state.activeCount += 1;
        written += 1;
      }
    }

    for (const key of state.trackers.keys()) {
      if (!state.seenKeys.has(key)) state.trackers.delete(key);
    }

    if (written === 0) return;

    geometry.instanceCount = state.activeCount;
    flagSlice(spawnPosAttr, firstIndex, written, MAX_PARTICLES);
    flagSlice(velocityAttr, firstIndex, written, MAX_PARTICLES);
    flagSlice(spawnTimeAttr, firstIndex, written, MAX_PARTICLES);
    flagSlice(seedAttr, firstIndex, written, MAX_PARTICLES);
  });

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
      (material.uniforms.uMap.value as THREE.Texture).dispose();
    },
    [geometry, material],
  );

  return (
    <mesh
      name="env:wheelDustMesh"
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={2}
    />
  );
}
