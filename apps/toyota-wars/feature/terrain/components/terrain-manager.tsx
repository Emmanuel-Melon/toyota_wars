// apps/toyota-wars/feature/terrain/components/terrain-manager.tsx
"use client";

import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { Environment } from "@toyota/models";
import { TIME_OF_DAY } from "@toyota/missions";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import { useMission } from "@/store/missions/mission-selectors";
import { useGameFrame } from "@/render-loop";
import * as THREE from "three";
import type { RoadNetwork, RoadPath } from "@/lib/map/map.network";
import type { TerrainSampler } from "@/lib/map/map.terrain";

type WorldPoint = { readonly x: number; readonly z: number };

interface TerrainManagerProps {
  focus: WorldPoint;
  bound: number;
  terrain: TerrainSampler;
  network: RoadNetwork;
  chunkSize?: number;
  segments?: number;
  renderRadius?: number;
}

type ViewChunk = {
  key: string;
  chunkX: number;
  chunkZ: number;
  ring: number;
  segments: number;
};

type ChunkSlot = {
  mesh: THREE.Mesh;
  chunkX: number;
  chunkZ: number;
  currentSegments: number;
  targetSegments: number;
  ring: number;
};

const TRACK_TEXTURE_SIZE = 2048;
const ROAD_SHOULDER_WIDTH = 20; // matches SHOULDER = 10 m on each side
const PAD_SHOULDER_FEATHER = 12;
const TERRAIN_LRU_MAX_ENTRIES = 400;
const TERRAIN_BUILD_BUDGET_MS = 2.5;
const PLACEHOLDER_GEOMETRY = new THREE.BufferGeometry();

function strokeRoadPath(
  ctx: CanvasRenderingContext2D,
  path: RoadPath,
  bound: number,
  pxPerMeter: number,
): void {
  ctx.beginPath();
  for (let i = 0; i < path.count; i++) {
    const px = (path.x[i] + bound) * pxPerMeter;
    const py = (path.z[i] + bound) * pxPerMeter;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function createTrackMap(network: RoadNetwork, bound: number): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TRACK_TEXTURE_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const fallback = new THREE.DataTexture(
      new Uint8Array([0]),
      1,
      1,
      THREE.RedFormat,
    );
    fallback.needsUpdate = true;
    return fallback;
  }

  const worldSpan = Math.max(1, bound * 2);
  const pxPerMeter = TRACK_TEXTURE_SIZE / worldSpan;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, TRACK_TEXTURE_SIZE, TRACK_TEXTURE_SIZE);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Pass 1: Soft graded shoulder bleed (matches SHOULDER = 10 m) & location pads
  const blurPx = Math.max(2, Math.round(6 * pxPerMeter));
  ctx.filter = `blur(${blurPx}px)`;
  ctx.strokeStyle = "rgba(255,255,255,0.55)";
  for (const path of network.paths) {
    ctx.lineWidth = Math.max(
      1,
      (path.width + ROAD_SHOULDER_WIDTH) * pxPerMeter,
    );
    strokeRoadPath(ctx, path, bound, pxPerMeter);
  }

  ctx.fillStyle = "rgba(255,255,255,0.45)";
  for (const loc of network.locations.values()) {
    const px = (loc.x + bound) * pxPerMeter;
    const py = (loc.z + bound) * pxPerMeter;
    const radius = Math.max(
      1,
      (loc.padRadius + PAD_SHOULDER_FEATHER) * pxPerMeter,
    );
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pass 2: Core roadbed darkening
  ctx.filter = "none";
  ctx.strokeStyle = "#ffffff";
  for (const path of network.paths) {
    ctx.lineWidth = Math.max(1, path.width * pxPerMeter);
    strokeRoadPath(ctx, path, bound, pxPerMeter);
  }

  // Pack R channel only -> ~4 MB VRAM instead of 16 MB RGBA CanvasTexture
  const rgba = ctx.getImageData(
    0,
    0,
    TRACK_TEXTURE_SIZE,
    TRACK_TEXTURE_SIZE,
  ).data;
  const red = new Uint8Array(TRACK_TEXTURE_SIZE * TRACK_TEXTURE_SIZE);
  for (let i = 0, j = 0; i < red.length; i++, j += 4) {
    red[i] = rgba[j];
  }

  const texture = new THREE.DataTexture(
    red,
    TRACK_TEXTURE_SIZE,
    TRACK_TEXTURE_SIZE,
    THREE.RedFormat,
  );
  texture.flipY = false;
  texture.unpackAlignment = 1;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Terrain LOD by Chebyshev ring around the snapped focus chunk.
 *
 * The focus snaps to chunk-size multiples, so the player can sit anywhere in
 * rings 0-1; both stay at full resolution. Beyond that, each step halves the
 * grid (64/32/16/8/4), with downward skirts hiding T-junction seams.
 */
const TERRAIN_LOD_RINGS: ReadonlyArray<{ maxRing: number; divisor: number }> = [
  { maxRing: 1, divisor: 1 },
  { maxRing: 2, divisor: 2 },
  { maxRing: 4, divisor: 4 },
  { maxRing: 9, divisor: 8 },
];
const TERRAIN_FAR_DIVISOR = 16;
const TERRAIN_MIN_SEGMENTS = 2;

function segmentsForRing(ring: number, nearSegments: number): number {
  const near = Math.min(64, Math.max(48, nearSegments));
  const divisor =
    TERRAIN_LOD_RINGS.find((lod) => ring <= lod.maxRing)?.divisor ??
    TERRAIN_FAR_DIVISOR;
  return Math.max(TERRAIN_MIN_SEGMENTS, Math.round(near / divisor));
}

function collectActiveGeometryKeys(
  chunks: ReadonlyMap<string, ChunkSlot>,
  chunkSize: number,
): Set<string> {
  const activeKeys = new Set<string>();
  for (const slot of chunks.values()) {
    if (slot.currentSegments > 0) {
      activeKeys.add(
        Environment.getTerrainChunkGeometryKey({
          chunkX: slot.chunkX,
          chunkZ: slot.chunkZ,
          size: chunkSize,
          segments: slot.currentSegments,
        }),
      );
    }
    if (slot.targetSegments !== slot.currentSegments) {
      activeKeys.add(
        Environment.getTerrainChunkGeometryKey({
          chunkX: slot.chunkX,
          chunkZ: slot.chunkZ,
          size: chunkSize,
          segments: slot.targetSegments,
        }),
      );
    }
  }
  return activeKeys;
}

export const TerrainManager = memo(function TerrainManager({
  focus,
  bound,
  terrain,
  network,
  chunkSize = 120,
  segments = 64,
  renderRadius = 2,
}: TerrainManagerProps) {
  const view = useMemo(() => {
    const center = Environment.worldToChunk(focus.x, focus.z, chunkSize);
    const min = Environment.worldToChunk(-bound, -bound, chunkSize);
    const max = Environment.worldToChunk(bound, bound, chunkSize);

    const chunks: ViewChunk[] = [];
    for (const key of Environment.chunksAround(center, renderRadius)) {
      const { x, z } = Environment.parseChunkKey(key);
      if (x < min.x || x > max.x || z < min.z || z > max.z) continue;
      const ring = Math.max(Math.abs(x - center.x), Math.abs(z - center.z));
      chunks.push({
        key,
        chunkX: x,
        chunkZ: z,
        ring,
        segments: segmentsForRing(ring, segments),
      });
    }
    return chunks;
  }, [bound, chunkSize, focus.x, focus.z, renderRadius, segments]);

  const previousViewKeys = useRef<Set<string>>(new Set());
  useEffect(() => {
    const nextKeys = new Set(view.map((chunk) => chunk.key));
    let added = 0;
    let removed = 0;
    for (const key of nextKeys) {
      if (!previousViewKeys.current.has(key)) added += 1;
    }
    for (const key of previousViewKeys.current) {
      if (!nextKeys.has(key)) removed += 1;
    }
    previousViewKeys.current = nextKeys;
    if (added > 0) perfMetrics.recordEvent("map.terrainChunkAdd", added);
    if (removed > 0) perfMetrics.recordEvent("map.terrainChunkRemove", removed);
  }, [view]);

  const { mission } = useMission();
  const isNight = mission?.timeOfDay === TIME_OF_DAY.NIGHT;

  const trackMap = useMemo(
    () => createTrackMap(network, bound),
    [bound, network],
  );
  const worldMin = useMemo<[number, number]>(() => [-bound, -bound], [bound]);
  const worldSpan = Math.max(1, bound * 2);
  const atmosUniformsRef = useRef({
    uAtmosContrast: { value: 1.08 },
    uAtmosWarmth: { value: 0.52 },
    uAtmosShadowTint: { value: 0.42 },
    uAtmosDustHaze: { value: 0.16 },
    uAtmosGrain: { value: 0.032 },
  });

  useEffect(() => {
    const u = atmosUniformsRef.current;
    u.uAtmosWarmth.value = isNight ? 0.18 : 0.52;
    u.uAtmosDustHaze.value = isNight ? 0.06 : 0.16;
    u.uAtmosShadowTint.value = isNight ? 0.52 : 0.42;
  }, [isNight]);

  const material = useMemo(() => {
    // 5 m world-scale tiling for crisp close-range wind-blown sand ripples
    const { colorMap, roughnessMap, normalMap, macroNoiseMap } =
      Environment.getProceduralGroundTextures(chunkSize / 5);
    const mat = new THREE.MeshStandardMaterial({
      map: colorMap,
      roughnessMap,
      normalMap,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughness: 0.92,
      metalness: 0.0,
    });
    mat.customProgramCacheKey = () => "terrain-sand-roads-atmos-v3";

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTrack = { value: trackMap };
      shader.uniforms.uMacroNoise = { value: macroNoiseMap };
      shader.uniforms.uWorldMin = { value: new THREE.Vector2(...worldMin) };
      shader.uniforms.uWorldSpan = { value: worldSpan };
      Object.assign(shader.uniforms, atmosUniformsRef.current);

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec2 vWorldXZ;
          varying float vCamDist;`,
        )
        .replace(
          "#include <project_vertex>",
          `#include <project_vertex>
          vec4 terrainWorldPos = modelMatrix * vec4(transformed, 1.0);
          vWorldXZ = terrainWorldPos.xz;
          vCamDist = length(mvPosition.xyz);`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec2 vWorldXZ;
          varying float vCamDist;
          uniform sampler2D uTrack;
          uniform sampler2D uMacroNoise;
          uniform vec2 uWorldMin;
          uniform float uWorldSpan;
          uniform float uAtmosContrast;
          uniform float uAtmosWarmth;
          uniform float uAtmosShadowTint;
          uniform float uAtmosDustHaze;
          uniform float uAtmosGrain;

          float terrainAtmosHash(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
          }`,
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          float macroFar = texture2D(uMacroNoise, vWorldXZ * 0.015).r;
          float macroMid = texture2D(uMacroNoise, vWorldXZ * 0.042 + vec2(0.37, 0.61)).r;
          // Macro desert brightness & warm ochre breakup (40-80 m scale)
          vec3 macroTint = mix(vec3(0.89, 0.85, 0.80), vec3(1.10, 1.04, 0.95), macroFar);
          diffuseColor.rgb *= macroTint;

          // Soft noise-perturbed roadbed & sand-drifted shoulders
          vec2 trackUv = (vWorldXZ - uWorldMin) / uWorldSpan;
          float rawTrack = texture2D(uTrack, trackUv).r;
          float roadBlend = smoothstep(0.24, 0.72, rawTrack + (macroMid - 0.5) * 0.36);
          float coreRut = smoothstep(0.76, 0.96, rawTrack);
          vec3 packedEarth = diffuseColor.rgb * vec3(0.56, 0.52, 0.47);
          packedEarth *= mix(1.0, 0.86, coreRut);
          diffuseColor.rgb = mix(diffuseColor.rgb, packedEarth, roadBlend);`,
        )
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>
          roughnessFactor = mix(roughnessFactor, 0.82, roadBlend * 0.45);`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `vec3 terrainGeoNormal = normal;
          #include <normal_fragment_maps>
          float terrainNormalFade = (1.0 - smoothstep(35.0, 75.0, vCamDist)) * (1.0 - roadBlend * 0.75);
          normal = normalize(mix(terrainGeoNormal, normal, terrainNormalFade));`,
        )
        .replace(
          "#include <opaque_fragment>",
          `#include <opaque_fragment>
          // Terrain-only Desert Atmosphere grade (no mirage shimmer, no screen vignette)
          vec3 atmosCol = pow(max(gl_FragColor.rgb, vec3(0.0)), vec3(1.0 / 2.2));

          // 1. Sun-baked contrast curve
          atmosCol = max((atmosCol - 0.5) * uAtmosContrast + 0.5, 0.0);

          // 2. Desert Split-Toning (golden ochre highlights + deep umber/twilight shadows)
          float atmosLuma = dot(atmosCol, vec3(0.299, 0.587, 0.114));
          vec3 atmosShadow = vec3(0.14, 0.11, 0.16);
          vec3 atmosHighlight = vec3(1.08, 0.91, 0.68);
          float atmosShadowW = smoothstep(0.55, 0.05, atmosLuma);
          float atmosHighW = smoothstep(0.35, 0.95, atmosLuma);
          atmosCol = mix(atmosCol, atmosCol * atmosHighlight + vec3(0.05, 0.025, 0.0), atmosHighW * uAtmosWarmth);
          atmosCol = mix(atmosCol, mix(atmosCol, atmosShadow, 0.42), atmosShadowW * uAtmosShadowTint);

          // 3. Warm atmospheric dust lift (stronger on mid/distant dunes)
          vec3 atmosDust = vec3(0.76, 0.58, 0.39);
          float atmosDistMask = smoothstep(25.0, 260.0, vCamDist) * 0.65 + 0.35;
          atmosCol = mix(atmosCol, max(atmosCol, atmosDust * 0.44), uAtmosDustHaze * atmosDistMask);

          // 4. Fine world-anchored sand grain (fades gently at distance to avoid shimmer)
          float grainFade = 1.0 - smoothstep(45.0, 140.0, vCamDist);
          float sandGrain = (terrainAtmosHash(floor(vWorldXZ * 14.0)) - 0.5) * uAtmosGrain * grainFade;
          atmosCol += vec3(sandGrain * 1.1, sandGrain * 0.95, sandGrain * 0.75);

          // Return cleanly to linear space below bloom threshold
          gl_FragColor.rgb = min(pow(clamp(atmosCol, 0.0, 1.0), vec3(2.2)), vec3(0.95));`,
        );
    };
    return mat;
  }, [chunkSize, trackMap, worldMin, worldSpan]);

  const groupRef = useRef<THREE.Group>(null);
  const chunksRef = useRef<Map<string, ChunkSlot>>(new Map());
  const pendingRef = useRef<string[]>([]);
  const pendingSetRef = useRef<Set<string>>(new Set());
  const contextRef = useRef<{
    terrain: TerrainSampler;
    chunkSize: number;
  } | null>(null);
  const materialRef = useRef(material);
  materialRef.current = material;

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;

    const isNewContext =
      !contextRef.current ||
      contextRef.current.terrain !== terrain ||
      contextRef.current.chunkSize !== chunkSize;

    if (isNewContext) {
      for (const slot of chunksRef.current.values()) {
        if (slot.mesh.parent === group) group.remove(slot.mesh);
      }
      chunksRef.current.clear();
      pendingRef.current.length = 0;
      pendingSetRef.current.clear();
      contextRef.current = { terrain, chunkSize };
    }

    const activeByKey = new Map<string, ViewChunk>();
    for (const chunk of view) {
      activeByKey.set(chunk.key, chunk);
    }

    for (const [key, slot] of chunksRef.current) {
      if (activeByKey.has(key)) continue;
      if (slot.mesh.parent === group) group.remove(slot.mesh);
      chunksRef.current.delete(key);
      pendingSetRef.current.delete(key);
    }

    for (const chunk of view) {
      const existing = chunksRef.current.get(chunk.key);
      const isCached = Environment.hasTerrainChunkGeometry({
        chunkX: chunk.chunkX,
        chunkZ: chunk.chunkZ,
        terrain,
        size: chunkSize,
        segments: chunk.segments,
      });

      if (!existing) {
        const mesh = new THREE.Mesh(PLACEHOLDER_GEOMETRY, material);
        mesh.position.set(
          chunk.chunkX * chunkSize,
          0,
          chunk.chunkZ * chunkSize,
        );
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        mesh.frustumCulled = true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();

        if (isNewContext || isCached) {
          mesh.geometry = Environment.getTerrainChunkGeometry({
            chunkX: chunk.chunkX,
            chunkZ: chunk.chunkZ,
            terrain,
            size: chunkSize,
            segments: chunk.segments,
          });
          group.add(mesh);
          chunksRef.current.set(chunk.key, {
            mesh,
            chunkX: chunk.chunkX,
            chunkZ: chunk.chunkZ,
            currentSegments: chunk.segments,
            targetSegments: chunk.segments,
            ring: chunk.ring,
          });
        } else {
          chunksRef.current.set(chunk.key, {
            mesh,
            chunkX: chunk.chunkX,
            chunkZ: chunk.chunkZ,
            currentSegments: 0,
            targetSegments: chunk.segments,
            ring: chunk.ring,
          });
          pendingSetRef.current.add(chunk.key);
          pendingRef.current.push(chunk.key);
        }
        continue;
      }

      existing.ring = chunk.ring;
      existing.targetSegments = chunk.segments;
      if (existing.mesh.material !== material) {
        existing.mesh.material = material;
      }

      if (existing.currentSegments !== chunk.segments) {
        if (isCached) {
          existing.mesh.geometry = Environment.getTerrainChunkGeometry({
            chunkX: chunk.chunkX,
            chunkZ: chunk.chunkZ,
            terrain,
            size: chunkSize,
            segments: chunk.segments,
          });
          existing.currentSegments = chunk.segments;
          if (existing.mesh.parent !== group) group.add(existing.mesh);
          pendingSetRef.current.delete(chunk.key);
        } else if (!pendingSetRef.current.has(chunk.key)) {
          pendingSetRef.current.add(chunk.key);
          pendingRef.current.push(chunk.key);
        }
      }
    }

    if (pendingRef.current.length > 1) {
      pendingRef.current.sort(
        (a, b) =>
          (chunksRef.current.get(a)?.ring ?? Infinity) -
          (chunksRef.current.get(b)?.ring ?? Infinity),
      );
    }

    Environment.pruneTerrainChunkGeometry(
      terrain,
      collectActiveGeometryKeys(chunksRef.current, chunkSize),
      TERRAIN_LRU_MAX_ENTRIES,
    );
  }, [chunkSize, material, terrain, view]);

  useGameFrame(() => {
    const pending = pendingRef.current;
    if (pending.length === 0) return;

    const ctx = contextRef.current;
    const group = groupRef.current;
    if (!ctx || !group) return;

    const startMs = performance.now();
    let built = 0;

    while (pending.length > 0) {
      const key = pending.shift()!;
      pendingSetRef.current.delete(key);

      const slot = chunksRef.current.get(key);
      if (!slot || slot.currentSegments === slot.targetSegments) continue;

      slot.mesh.geometry = Environment.getTerrainChunkGeometry({
        chunkX: slot.chunkX,
        chunkZ: slot.chunkZ,
        terrain: ctx.terrain,
        size: ctx.chunkSize,
        segments: slot.targetSegments,
      });
      slot.mesh.material = materialRef.current;
      slot.currentSegments = slot.targetSegments;
      if (slot.mesh.parent !== group) group.add(slot.mesh);
      built += 1;

      if (performance.now() - startMs >= TERRAIN_BUILD_BUDGET_MS) {
        break;
      }
    }

    if (pending.length === 0 && built > 0) {
      Environment.pruneTerrainChunkGeometry(
        ctx.terrain,
        collectActiveGeometryKeys(chunksRef.current, ctx.chunkSize),
        TERRAIN_LRU_MAX_ENTRIES,
      );
    }
  }, "presentation");

  useEffect(() => () => trackMap.dispose(), [trackMap]);
  useEffect(() => () => material.dispose(), [material]);
  useLayoutEffect(
    () => () => {
      const group = groupRef.current;
      if (group) {
        for (const slot of chunksRef.current.values()) {
          if (slot.mesh.parent === group) group.remove(slot.mesh);
        }
      }
      chunksRef.current.clear();
      pendingRef.current.length = 0;
      pendingSetRef.current.clear();
      contextRef.current = null;
      Environment.clearTerrainChunkGeometry(terrain);
    },
    [terrain],
  );

  return <group ref={groupRef} />;
});
