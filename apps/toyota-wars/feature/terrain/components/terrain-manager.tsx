// apps/toyota-wars/feature/terrain/components/terrain-manager.tsx
"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { Environment } from "@toyota/models";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { RoadNetwork } from "@/lib/map/map.network";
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
  segments: number;
};

type TerrainMesh = {
  key: string;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
};

const TRACK_TEXTURE_SIZE = 256;

function createTrackMap(network: RoadNetwork, bound: number): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TRACK_TEXTURE_SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    const texture = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    texture.needsUpdate = true;
    return texture;
  }

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, TRACK_TEXTURE_SIZE, TRACK_TEXTURE_SIZE);
  ctx.strokeStyle = "#ffffff";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  const span = Math.max(1, bound * 2);
  const scale = TRACK_TEXTURE_SIZE / span;
  for (const path of network.paths) {
    ctx.lineWidth = Math.max(1, path.width * scale);
    ctx.beginPath();
    for (let i = 0; i < path.count; i++) {
      const px = ((path.x[i] + bound) / span) * TRACK_TEXTURE_SIZE;
      const py = ((path.z[i] + bound) / span) * TRACK_TEXTURE_SIZE;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Terrain LOD by Chebyshev ring around the snapped focus chunk.
 *
 * The focus snaps to chunk-size multiples, so the player can sit anywhere in
 * rings 0-1; both stay at full resolution. Beyond that, each step halves the
 * grid so neighbouring LODs keep sharing edge vertices (64/32/16/8/4).
 *
 * Previously the full-res ring scaled with `renderRadius * 0.18`: on a large
 * map (renderRadius 20) that put 9x9 chunks at 64 segments (~660k triangles)
 * before shadows. This table caps the full-res area at 3x3 chunks.
 */
const TERRAIN_LOD_RINGS: ReadonlyArray<{ maxRing: number; divisor: number }> =
  [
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

function worldChunkKey(chunk: ViewChunk): string {
  return `${chunk.key}@${chunk.segments}`;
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

  const worldChunkCache = useRef<Map<string, THREE.BufferGeometry>>(new Map());
  const cachedContext = useRef<{
    terrain: TerrainSampler;
    chunkSize: number;
  } | null>(null);

  if (
    !cachedContext.current ||
    cachedContext.current.terrain !== terrain ||
    cachedContext.current.chunkSize !== chunkSize
  ) {
    for (const geometry of worldChunkCache.current.values()) {
      geometry.dispose();
    }
    worldChunkCache.current.clear();
    cachedContext.current = { terrain, chunkSize };
  }

  useEffect(() => {
    const activeWorldKeys = new Set(view.map(worldChunkKey));
    for (const [key, geometry] of worldChunkCache.current) {
      if (activeWorldKeys.has(key)) continue;
      geometry.dispose();
      worldChunkCache.current.delete(key);
    }

    const activeKeys = new Set(
      view.map((chunk) =>
        Environment.getTerrainChunkGeometryKey({
          chunkX: chunk.chunkX,
          chunkZ: chunk.chunkZ,
          size: chunkSize,
          segments: chunk.segments,
        }),
      ),
    );
    Environment.pruneTerrainChunkGeometry(terrain, activeKeys);
  }, [chunkSize, terrain, view]);

  const trackMap = useMemo(
    () => createTrackMap(network, bound),
    [bound, network],
  );
  const worldMin = useMemo<[number, number]>(() => [-bound, -bound], [bound]);
  const worldSpan = Math.max(1, bound * 2);
  const material = useMemo(() => {
    const { colorMap, roughnessMap } = Environment.getProceduralGroundTextures(
      chunkSize / 12,
    );
    const mat = new THREE.MeshStandardMaterial({
      map: colorMap,
      roughnessMap,
      roughness: 0.85,
      metalness: 0.05,
    });
    mat.customProgramCacheKey = () => "terrain-road-track-v1";

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTrack = { value: trackMap };
      shader.uniforms.uWorldMin = { value: new THREE.Vector2(...worldMin) };
      shader.uniforms.uWorldSpan = { value: worldSpan };

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec2 vWorldXZ;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          vec4 terrainWorldPos = modelMatrix * vec4(transformed, 1.0);
          vWorldXZ = terrainWorldPos.xz;`,
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
          varying vec2 vWorldXZ;
          uniform sampler2D uTrack;
          uniform vec2 uWorldMin;
          uniform float uWorldSpan;`,
        )
        .replace(
          "#include <map_fragment>",
          `#include <map_fragment>
          vec2 trackUv = (vWorldXZ - uWorldMin) / uWorldSpan;
          float roadTrack = texture2D(uTrack, trackUv).r;
          diffuseColor.rgb *= mix(1.0, 0.45, roadTrack);`,
        );
    };
    return mat;
  }, [chunkSize, trackMap, worldMin, worldSpan]);

  const terrainMeshes = useMemo<TerrainMesh[]>(() => {
    if (view.length === 0) return [];
    const bySegments = new Map<number, ViewChunk[]>();
    for (const chunk of view) {
      let bucket = bySegments.get(chunk.segments);
      if (!bucket) {
        bucket = [];
        bySegments.set(chunk.segments, bucket);
      }
      bucket.push(chunk);
    }

    const meshes: TerrainMesh[] = [];
    for (const [segments, chunks] of bySegments) {
      const geometries = chunks.map((chunk) => {
        const cacheKey = worldChunkKey(chunk);
        let geometry = worldChunkCache.current.get(cacheKey);
        if (!geometry) {
          const source = Environment.getTerrainChunkGeometry({
            chunkX: chunk.chunkX,
            chunkZ: chunk.chunkZ,
            terrain,
            size: chunkSize,
            segments: chunk.segments,
          });
          geometry = source.clone();
          geometry.rotateX(-Math.PI / 2);
          geometry.translate(
            chunk.chunkX * chunkSize,
            0,
            chunk.chunkZ * chunkSize,
          );
          worldChunkCache.current.set(cacheKey, geometry);
        }
        return geometry;
      });
      const merged =
        geometries.length === 1
          ? geometries[0].clone()
          : mergeGeometries(geometries, false);
      if (!merged) continue;
      if (geometries.length > 1) {
        merged.computeBoundingBox();
        merged.computeBoundingSphere();
      }
      meshes.push({
        key: `${segments}:${chunks.map((chunk) => chunk.key).join(",")}`,
        geometry: merged,
        material,
      });
    }

    return meshes;
  }, [chunkSize, material, terrain, view]);

  useEffect(() => () => trackMap.dispose(), [trackMap]);
  useEffect(() => () => material.dispose(), [material]);
  useEffect(() => () => {
    for (const mesh of terrainMeshes) mesh.geometry.dispose();
  }, [terrainMeshes]);
  useEffect(
    () => () => {
      for (const geometry of worldChunkCache.current.values()) {
        geometry.dispose();
      }
      worldChunkCache.current.clear();
      Environment.clearTerrainChunkGeometry(terrain);
    },
    [terrain],
  );

  return (
    <group>
      {terrainMeshes.map((mesh) => (
        <mesh
          key={mesh.key}
          geometry={mesh.geometry}
          material={mesh.material}
          receiveShadow
        />
      ))}
    </group>
  );
});
