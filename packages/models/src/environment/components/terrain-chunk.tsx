// packages/models/src/environment/components/terrain-chunk.tsx
import { memo, useMemo } from "react";
import * as THREE from "three";
import type { TerrainSampler } from "../types";

type TerrainChunkProps = {
  chunkX: number;
  chunkZ: number;
  terrain: TerrainSampler;
  material: THREE.Material;
  size?: number;
  segments?: number;
};

export type TerrainChunkGeometryOptions = {
  chunkX: number;
  chunkZ: number;
  terrain: TerrainSampler;
  size: number;
  segments: number;
};

const SKIRT_DEPTH = 2.5;
const DEFAULT_MAX_CACHED_CHUNKS = 400;

const geometryCaches = new WeakMap<
  TerrainSampler,
  Map<string, THREE.BufferGeometry>
>();

function geometryKey(
  chunkX: number,
  chunkZ: number,
  size: number,
  segments: number,
): string {
  return `${chunkX}:${chunkZ}:${size}:${segments}`;
}

function buildGeometry(
  originX: number,
  originZ: number,
  size: number,
  segments: number,
  terrain: TerrainSampler,
): THREE.BufferGeometry {
  const cols = segments + 1;
  const stride = segments + 3; // 1-cell border on all 4 sides for central-difference normals
  const heights = new Float32Array(stride * stride);
  const step = size / segments;
  const half = size * 0.5;

  for (let iz = 0; iz < stride; iz++) {
    const worldZ = originZ - half + (iz - 1) * step;
    const row = iz * stride;
    for (let ix = 0; ix < stride; ix++) {
      const worldX = originX - half + (ix - 1) * step;
      heights[row + ix] = terrain.getHeight(worldX, worldZ);
    }
  }

  const topVertexCount = cols * cols;
  const totalVertexCount = topVertexCount + 4 * cols;
  const topIndexCount = segments * segments * 6;
  const totalIndexCount = topIndexCount + 4 * segments * 6;

  const positions = new Float32Array(totalVertexCount * 3);
  const normals = new Float32Array(totalVertexCount * 3);
  const uvs = new Float32Array(totalVertexCount * 2);
  const indices =
    totalVertexCount > 65535
      ? new Uint32Array(totalIndexCount)
      : new Uint16Array(totalIndexCount);

  const twoStep = 2 * step;
  for (let iz = 0; iz <= segments; iz++) {
    const localZ = -half + iz * step;
    const v = 1 - iz / segments;
    const heightRow = (iz + 1) * stride;
    const gridRow = iz * cols;

    for (let ix = 0; ix <= segments; ix++) {
      const localX = -half + ix * step;
      const u = ix / segments;
      const c = heightRow + (ix + 1);
      const h = heights[c];

      const nx = heights[c - 1] - heights[c + 1];
      const ny = twoStep;
      const nz = heights[c - stride] - heights[c + stride];
      const invLen = 1 / (Math.hypot(nx, ny, nz) || 1);

      const vert = gridRow + ix;
      const p3 = vert * 3;
      const u2 = vert * 2;
      positions[p3] = localX;
      positions[p3 + 1] = h;
      positions[p3 + 2] = localZ;

      normals[p3] = nx * invLen;
      normals[p3 + 1] = ny * invLen;
      normals[p3 + 2] = nz * invLen;

      uvs[u2] = u;
      uvs[u2 + 1] = v;
    }
  }

  let indexCursor = 0;
  for (let iz = 0; iz < segments; iz++) {
    const row = iz * cols;
    for (let ix = 0; ix < segments; ix++) {
      const a = row + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices[indexCursor++] = a;
      indices[indexCursor++] = c;
      indices[indexCursor++] = b;
      indices[indexCursor++] = b;
      indices[indexCursor++] = c;
      indices[indexCursor++] = d;
    }
  }

  // Downward edge skirts ordered CCW around perimeter so outward faces are front-facing.
  // Skirt vertices reuse top-edge normals/UVs to avoid harsh seam lighting.
  let vertexCursor = topVertexCount;
  const edgeIndices = new Int32Array(cols);
  const appendSkirt = () => {
    const baseStart = vertexCursor;
    for (let i = 0; i < cols; i++) {
      const src = edgeIndices[i];
      const src3 = src * 3;
      const src2 = src * 2;
      const dst3 = vertexCursor * 3;
      const dst2 = vertexCursor * 2;

      positions[dst3] = positions[src3];
      positions[dst3 + 1] = positions[src3 + 1] - SKIRT_DEPTH;
      positions[dst3 + 2] = positions[src3 + 2];

      normals[dst3] = normals[src3];
      normals[dst3 + 1] = normals[src3 + 1];
      normals[dst3 + 2] = normals[src3 + 2];

      uvs[dst2] = uvs[src2];
      uvs[dst2 + 1] = uvs[src2 + 1];
      vertexCursor += 1;
    }

    for (let i = 0; i < segments; i++) {
      const t0 = edgeIndices[i];
      const t1 = edgeIndices[i + 1];
      const b0 = baseStart + i;
      const b1 = baseStart + i + 1;
      indices[indexCursor++] = t0;
      indices[indexCursor++] = b0;
      indices[indexCursor++] = t1;
      indices[indexCursor++] = t1;
      indices[indexCursor++] = b0;
      indices[indexCursor++] = b1;
    }
  };

  // North edge (iz = 0, East -> West)
  for (let i = 0; i < cols; i++) edgeIndices[i] = segments - i;
  appendSkirt();

  // West edge (ix = 0, North -> South)
  for (let i = 0; i < cols; i++) edgeIndices[i] = i * cols;
  appendSkirt();

  // South edge (iz = segments, West -> East)
  for (let i = 0; i < cols; i++) edgeIndices[i] = segments * cols + i;
  appendSkirt();

  // East edge (ix = segments, South -> North)
  for (let i = 0; i < cols; i++) {
    edgeIndices[i] = (segments - i) * cols + segments;
  }
  appendSkirt();

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function clearTerrainChunkGeometry(terrain: TerrainSampler): void {
  const cache = geometryCaches.get(terrain);
  if (!cache) return;
  cache.forEach((geometry) => geometry.dispose());
  geometryCaches.delete(terrain);
}

export function getTerrainChunkGeometryKey({
  chunkX,
  chunkZ,
  size,
  segments,
}: Omit<TerrainChunkGeometryOptions, "terrain">): string {
  return geometryKey(chunkX, chunkZ, size, segments);
}

export function hasTerrainChunkGeometry({
  chunkX,
  chunkZ,
  terrain,
  size,
  segments,
}: TerrainChunkGeometryOptions): boolean {
  const cache = geometryCaches.get(terrain);
  if (!cache) return false;
  return cache.has(geometryKey(chunkX, chunkZ, size, segments));
}

/**
 * LRU-trim inactive chunk geometries above `maxEntries`, never evicting
 * any geometry currently referenced by `activeKeys`.
 */
export function pruneTerrainChunkGeometry(
  terrain: TerrainSampler,
  activeKeys: ReadonlySet<string>,
  maxEntries = DEFAULT_MAX_CACHED_CHUNKS,
): void {
  const cache = geometryCaches.get(terrain);
  if (!cache || cache.size <= maxEntries) return;

  for (const [key, geometry] of cache) {
    if (cache.size <= maxEntries) break;
    if (activeKeys.has(key)) continue;
    geometry.dispose();
    cache.delete(key);
  }
}

export function getTerrainChunkGeometry({
  chunkX,
  chunkZ,
  terrain,
  size,
  segments,
}: TerrainChunkGeometryOptions): THREE.BufferGeometry {
  let cache = geometryCaches.get(terrain);
  if (!cache) {
    cache = new Map();
    geometryCaches.set(terrain, cache);
  }

  const key = geometryKey(chunkX, chunkZ, size, segments);
  const existing = cache.get(key);
  if (existing) {
    // Refresh LRU recency
    cache.delete(key);
    cache.set(key, existing);
    return existing;
  }

  const originX = chunkX * size;
  const originZ = chunkZ * size;
  const geometry = buildGeometry(originX, originZ, size, segments, terrain);
  cache.set(key, geometry);
  return geometry;
}

export const TerrainChunk = memo(function TerrainChunk({
  chunkX,
  chunkZ,
  terrain,
  material,
  size = 120,
  segments = 64,
}: TerrainChunkProps) {
  const originX = chunkX * size;
  const originZ = chunkZ * size;

  const geometry = useMemo(
    () => getTerrainChunkGeometry({ chunkX, chunkZ, terrain, size, segments }),
    [chunkX, chunkZ, size, segments, terrain],
  );

  return (
    <mesh
      position={[originX, 0, originZ]}
      geometry={geometry}
      material={material}
      receiveShadow
    />
  );
});
