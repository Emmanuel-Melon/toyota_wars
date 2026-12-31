// packages/models/src/environment/components/arena-obstacles.tsx
import { useEffect, useMemo, useState } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DodecahedronGeometry,
  Matrix3,
  MeshStandardMaterial,
  Object3D,
  Vector3,
} from "three";
import { worldToChunk } from "../chunks";
import type { RockObstacleVisual, TerrainSampler } from "../types";
import { loadRockPackGltf, type LoadedRockPack } from "./rock-gltf";

const DEFAULT_ROCKS_MODEL_URL = "/models/environment/rocks.glb";
const PROCEDURAL_ROCK_PALETTE = [
  "#77694e",
  "#6d624c",
  "#7f7258",
  "#655c4a",
] as const;
// Lighter warm sandstone tints multiplied against the GLB sandstone BaseColor + baked COLOR_0 AO.
const GLB_ROCK_TINTS = ["#e6dac7", "#d8c9b2", "#efe3cf", "#cbbca5"] as const;
const PROCEDURAL_ROCK_VARIANTS = 8;
const OBSTACLE_CELL_SIZE = 240;

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function createDeformedRockGeometry(seed: number): DodecahedronGeometry {
  const geo = new DodecahedronGeometry(1, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = Math.sin(x * 4.7 + seed * 1.3) * Math.cos(z * 5.1 - seed * 0.9);
    const factor = 1 + n * 0.14;
    pos.setXYZ(i, x * factor, y * (0.78 + n * 0.1), z * factor);
  }
  geo.computeVertexNormals();
  return geo;
}

type RockEntry = {
  variant: number;
  x: number;
  y: number;
  z: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  rotationY: number;
  color: string;
};

type RockCellMesh = {
  key: string;
  geometry: BufferGeometry;
};

type ArenaObstaclesProps = {
  obstacles: readonly RockObstacleVisual[];
  terrain: TerrainSampler;
  focus?: { readonly x: number; readonly z: number };
  visibleRadius?: number;
  /** Path to the multi-variant Blender rock pack (`Rock_01`..`Rock_06`). */
  rocksModelUrl?: string;
};

function bakeRockCellGeometry(
  rocks: readonly RockEntry[],
  variants: readonly BufferGeometry[],
  includeUv: boolean,
): BufferGeometry {
  let totalVertices = 0;
  for (const rock of rocks) {
    totalVertices += variants[rock.variant].attributes.position.count;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);
  const uvs = includeUv ? new Float32Array(totalVertices * 2) : null;

  const dummy = new Object3D();
  const normalMatrix = new Matrix3();
  const posVec = new Vector3();
  const normVec = new Vector3();
  const color = new Color();

  let cursor = 0;
  for (const rock of rocks) {
    const source = variants[rock.variant];
    const srcPos = source.attributes.position;
    const srcNorm = source.attributes.normal;
    const srcUv = uvs ? source.attributes.uv : undefined;
    const srcCol = source.attributes.color;

    dummy.position.set(rock.x, rock.y, rock.z);
    dummy.rotation.set(0.06, rock.rotationY, -0.05);
    dummy.scale.set(rock.scaleX, rock.scaleY, rock.scaleZ);
    dummy.updateMatrix();
    normalMatrix.getNormalMatrix(dummy.matrix);
    color.set(rock.color);

    const r = color.r;
    const g = color.g;
    const b = color.b;

    for (let i = 0; i < srcPos.count; i += 1) {
      posVec
        .set(srcPos.getX(i), srcPos.getY(i), srcPos.getZ(i))
        .applyMatrix4(dummy.matrix);
      normVec
        .set(srcNorm.getX(i), srcNorm.getY(i), srcNorm.getZ(i))
        .applyMatrix3(normalMatrix)
        .normalize();

      const p3 = cursor * 3;
      positions[p3] = posVec.x;
      positions[p3 + 1] = posVec.y;
      positions[p3 + 2] = posVec.z;

      normals[p3] = normVec.x;
      normals[p3 + 1] = normVec.y;
      normals[p3 + 2] = normVec.z;

      if (srcCol) {
        colors[p3] = r * srcCol.getX(i);
        colors[p3 + 1] = g * srcCol.getY(i);
        colors[p3 + 2] = b * srcCol.getZ(i);
      } else {
        colors[p3] = r;
        colors[p3 + 1] = g;
        colors[p3 + 2] = b;
      }

      if (uvs) {
        const p2 = cursor * 2;
        if (srcUv) {
          uvs[p2] = srcUv.getX(i);
          uvs[p2 + 1] = srcUv.getY(i);
        } else {
          uvs[p2] = 0;
          uvs[p2 + 1] = 0;
        }
      }

      cursor += 1;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  if (uvs) {
    geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function ArenaObstacles({
  obstacles,
  terrain,
  rocksModelUrl = DEFAULT_ROCKS_MODEL_URL,
}: ArenaObstaclesProps) {
  const [rockPack, setRockPack] = useState<LoadedRockPack | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRockPack(null);
    if (!rocksModelUrl) return undefined;

    loadRockPackGltf(rocksModelUrl)
      .then((loaded) => {
        if (!cancelled) setRockPack(loaded);
      })
      .catch(() => {
        if (!cancelled) setRockPack(null);
      });

    return () => {
      cancelled = true;
    };
  }, [rocksModelUrl]);

  const fallbackMaterial = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#ffffff",
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.04,
      }),
    [],
  );

  useEffect(() => () => fallbackMaterial.dispose(), [fallbackMaterial]);

  const activeMaterial = rockPack?.material ?? fallbackMaterial;

  // Partition rocks into 240 m spatial cells once per arena load so both the
  // main camera and the 80 m shadow frustum cull out-of-range rocks cleanly.
  const cellMeshes = useMemo<RockCellMesh[]>(() => {
    const useGltf = rockPack !== null && rockPack.variants.length > 0;
    const variantCount = useGltf
      ? rockPack.variants.length
      : PROCEDURAL_ROCK_VARIANTS;
    const palette = useGltf ? GLB_ROCK_TINTS : PROCEDURAL_ROCK_PALETTE;
    const byCell = new Map<string, RockEntry[]>();

    for (const obstacle of obstacles) {
      if (obstacle.shape === "box") continue;
      const seed = hashString(obstacle.id);
      const baseRadius = Math.max(0.2, obstacle.radius);
      const scaleX = baseRadius * (0.9 + ((seed % 17) / 17) * 0.35);
      const scaleY = baseRadius * (0.65 + (((seed >> 4) % 13) / 13) * 0.35);
      const scaleZ = baseRadius * (0.85 + (((seed >> 8) % 19) / 19) * 0.35);
      const groundY = terrain.getHeight(
        obstacle.position.x,
        obstacle.position.z,
      );

      const cell = worldToChunk(
        obstacle.position.x,
        obstacle.position.z,
        OBSTACLE_CELL_SIZE,
      );
      const cellKey = `${cell.x}:${cell.z}`;
      let list = byCell.get(cellKey);
      if (!list) {
        list = [];
        byCell.set(cellKey, list);
      }
      list.push({
        variant: seed % variantCount,
        x: obstacle.position.x,
        // Blender rocks have their base at Y=0 with a -0.25 m embed skirt,
        // whereas procedural dodecahedrons are centered vertically at Y=0.
        y: useGltf ? groundY : groundY + scaleY * 0.32,
        z: obstacle.position.z,
        scaleX,
        scaleY,
        scaleZ,
        rotationY: obstacle.rotation ?? ((seed % 360) * Math.PI) / 180,
        color: palette[seed % palette.length],
      });
    }

    if (byCell.size === 0) return [];

    const variants: readonly BufferGeometry[] = useGltf
      ? rockPack.variants
      : Array.from({ length: PROCEDURAL_ROCK_VARIANTS }, (_, variant) =>
          createDeformedRockGeometry(variant * 7919 + 13),
        );

    const cells: RockCellMesh[] = [];
    for (const [key, rocks] of byCell) {
      cells.push({
        key,
        geometry: bakeRockCellGeometry(rocks, variants, useGltf),
      });
    }

    if (!useGltf) {
      for (const variant of variants) variant.dispose();
    }
    return cells;
  }, [obstacles, terrain, rockPack]);

  useEffect(
    () => () => {
      for (const cell of cellMeshes) cell.geometry.dispose();
    },
    [cellMeshes],
  );

  return (
    <group name="arena-obstacles">
      {cellMeshes.map((cell) => (
        <mesh
          key={cell.key}
          geometry={cell.geometry}
          material={activeMaterial}
          castShadow
          receiveShadow
          frustumCulled
        />
      ))}
    </group>
  );
}
