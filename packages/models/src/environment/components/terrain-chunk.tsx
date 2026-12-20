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

const geometryCaches = new WeakMap<
  TerrainSampler,
  Map<string, THREE.PlaneGeometry>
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
): THREE.PlaneGeometry {
  const mesh = new THREE.PlaneGeometry(size, size, segments, segments);
  const posAttribute = mesh.attributes.position;
  const normalAttribute = mesh.attributes.normal;

  for (let i = 0; i < posAttribute.count; i++) {
    const localX = posAttribute.getX(i);
    const localY = posAttribute.getY(i);
    const worldX = localX + originX;
    const worldZ = originZ - localY;

    posAttribute.setZ(i, terrain.getHeight(worldX, worldZ));
  }

  posAttribute.needsUpdate = true;

  const delta = size / segments;
  for (let i = 0; i < posAttribute.count; i++) {
    const localX = posAttribute.getX(i);
    const localY = posAttribute.getY(i);
    const worldX = localX + originX;
    const worldZ = originZ - localY;

    const heightLeft = terrain.getHeight(worldX - delta, worldZ);
    const heightRight = terrain.getHeight(worldX + delta, worldZ);
    const heightLocalUp = terrain.getHeight(worldX, worldZ - delta);
    const heightLocalDown = terrain.getHeight(worldX, worldZ + delta);

    const nx = heightLeft - heightRight;
    const ny = heightLocalDown - heightLocalUp;
    const nz = 2 * delta;
    const length = Math.hypot(nx, ny, nz) || 1;
    normalAttribute.setXYZ(i, nx / length, ny / length, nz / length);
  }

  normalAttribute.needsUpdate = true;
  mesh.computeBoundingBox();
  mesh.computeBoundingSphere();
  return mesh;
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

export function pruneTerrainChunkGeometry(
  terrain: TerrainSampler,
  activeKeys: ReadonlySet<string>,
): void {
  const cache = geometryCaches.get(terrain);
  if (!cache) return;
  cache.forEach((geometry, key) => {
    if (activeKeys.has(key)) return;
    geometry.dispose();
    cache.delete(key);
  });
}

export function getTerrainChunkGeometry({
  chunkX,
  chunkZ,
  terrain,
  size,
  segments,
}: TerrainChunkGeometryOptions): THREE.PlaneGeometry {
  let cache = geometryCaches.get(terrain);
  if (!cache) {
    cache = new Map();
    geometryCaches.set(terrain, cache);
  }

  const key = geometryKey(chunkX, chunkZ, size, segments);
  let mesh = cache.get(key);
  if (!mesh) {
    const originX = chunkX * size;
    const originZ = chunkZ * size;
    mesh = buildGeometry(originX, originZ, size, segments, terrain);
    cache.set(key, mesh);
  }
  return mesh;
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
      rotation={[-Math.PI / 2, 0, 0]}
      geometry={geometry}
      material={material}
      receiveShadow
    />
  );
});
