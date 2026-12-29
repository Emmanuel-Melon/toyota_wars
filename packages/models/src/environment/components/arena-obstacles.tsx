// packages/models/src/environment/components/arena-obstacles.tsx
import { useEffect, useMemo } from "react";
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

const ROCK_PALETTE = ["#77694e", "#6d624c", "#7f7258", "#655c4a"] as const;
const ROCK_VARIANTS = 8;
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
};

function bakeRockCellGeometry(
  rocks: readonly RockEntry[],
  variants: readonly DodecahedronGeometry[],
): BufferGeometry {
  let totalVertices = 0;
  for (const rock of rocks) {
    totalVertices += variants[rock.variant].attributes.position.count;
  }

  const positions = new Float32Array(totalVertices * 3);
  const normals = new Float32Array(totalVertices * 3);
  const colors = new Float32Array(totalVertices * 3);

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

      colors[p3] = r;
      colors[p3 + 1] = g;
      colors[p3 + 2] = b;

      cursor += 1;
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function ArenaObstacles({ obstacles, terrain }: ArenaObstaclesProps) {
  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#ffffff",
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.04,
      }),
    [],
  );

  // Partition rocks into 240 m spatial cells once per arena load so both the
  // main camera and the 80 m shadow frustum cull out-of-range rocks cleanly.
  const cellMeshes = useMemo<RockCellMesh[]>(() => {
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
        variant: seed % ROCK_VARIANTS,
        x: obstacle.position.x,
        y: groundY + scaleY * 0.32,
        z: obstacle.position.z,
        scaleX,
        scaleY,
        scaleZ,
        rotationY: obstacle.rotation ?? ((seed % 360) * Math.PI) / 180,
        color: ROCK_PALETTE[seed % ROCK_PALETTE.length],
      });
    }

    if (byCell.size === 0) return [];

    const variants = Array.from({ length: ROCK_VARIANTS }, (_, variant) =>
      createDeformedRockGeometry(variant * 7919 + 13),
    );

    const cells: RockCellMesh[] = [];
    for (const [key, rocks] of byCell) {
      cells.push({
        key,
        geometry: bakeRockCellGeometry(rocks, variants),
      });
    }

    for (const variant of variants) variant.dispose();
    return cells;
  }, [obstacles, terrain]);

  useEffect(
    () => () => {
      for (const cell of cellMeshes) cell.geometry.dispose();
    },
    [cellMeshes],
  );

  useEffect(() => () => material.dispose(), [material]);

  return (
    <group name="arena-obstacles">
      {cellMeshes.map((cell) => (
        <mesh
          key={cell.key}
          geometry={cell.geometry}
          material={material}
          castShadow
          receiveShadow
          frustumCulled
        />
      ))}
    </group>
  );
}
