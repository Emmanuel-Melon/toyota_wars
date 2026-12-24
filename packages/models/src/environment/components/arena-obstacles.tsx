// packages/models/src/environment/components/arena-obstacles.tsx
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  Color,
  DodecahedronGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Sphere,
  Vector3,
} from "three";
import type { RockObstacleVisual, TerrainSampler } from "../types";

const ROCK_PALETTE = ["#77694e", "#6d624c", "#7f7258", "#655c4a"] as const;
const ROCK_VARIANTS = 8;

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
  id: string;
  seed: number;
  variant: number;
  x: number;
  y: number;
  z: number;
  scale: readonly [number, number, number];
  rotationY: number;
  color: string;
};

type ArenaObstaclesProps = {
  obstacles: readonly RockObstacleVisual[];
  terrain: TerrainSampler;
  focus?: { readonly x: number; readonly z: number };
  visibleRadius?: number;
};

export function ArenaObstacles({
  obstacles,
  terrain,
  focus,
  visibleRadius,
}: ArenaObstaclesProps) {
  const rockEntries = useMemo<RockEntry[]>(
    () =>
      obstacles
        .filter((obstacle) => obstacle.shape !== "box")
        .map((obstacle) => {
          const seed = hashString(obstacle.id);
          const baseRadius = Math.max(0.2, obstacle.radius);
          const scaleX = baseRadius * (0.9 + ((seed % 17) / 17) * 0.35);
          const scaleY = baseRadius * (0.65 + (((seed >> 4) % 13) / 13) * 0.35);
          const scaleZ = baseRadius * (0.85 + (((seed >> 8) % 19) / 19) * 0.35);
          const groundY = terrain.getHeight(
            obstacle.position.x,
            obstacle.position.z,
          );

          return {
            id: obstacle.id,
            seed,
            variant: seed % ROCK_VARIANTS,
            x: obstacle.position.x,
            y: groundY + scaleY * 0.32,
            z: obstacle.position.z,
            scale: [scaleX, scaleY, scaleZ] as const,
            rotationY: obstacle.rotation ?? ((seed % 360) * Math.PI) / 180,
            color: ROCK_PALETTE[seed % ROCK_PALETTE.length],
          };
        }),
    [obstacles, terrain],
  );

  const variantCounts = useMemo(() => {
    const counts = new Array<number>(ROCK_VARIANTS).fill(0);
    for (const rock of rockEntries) counts[rock.variant] += 1;
    return counts;
  }, [rockEntries]);

  const visibleRocks = useMemo(() => {
    if (!focus || visibleRadius === undefined) return rockEntries;
    const radiusSq = (visibleRadius + 8) ** 2;
    return rockEntries.filter((rock) => {
      const dx = rock.x - focus.x;
      const dz = rock.z - focus.z;
      return dx * dx + dz * dz <= radiusSq;
    });
  }, [rockEntries, focus?.x, focus?.z, visibleRadius]);

  const geometries = useMemo(
    () =>
      Array.from({ length: ROCK_VARIANTS }, (_, variant) =>
        createDeformedRockGeometry(variant * 7919 + 13),
      ),
    [],
  );

  const material = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.9,
        metalness: 0.04,
      }),
    [],
  );

  const meshes = useRef<Array<InstancedMesh | null>>([]);
  const dummy = useMemo(() => new Object3D(), []);
  const color = useMemo(() => new Color(), []);

  useLayoutEffect(() => {
    for (let variant = 0; variant < ROCK_VARIANTS; variant += 1) {
      const mesh = meshes.current[variant];
      if (!mesh) continue;
      let index = 0;
      for (const rock of visibleRocks) {
        if (rock.variant !== variant) continue;
        dummy.position.set(rock.x, rock.y, rock.z);
        dummy.rotation.set(0.06, rock.rotationY, -0.05);
        dummy.scale.set(rock.scale[0], rock.scale[1], rock.scale[2]);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        mesh.setColorAt(index, color.set(rock.color));
        index += 1;
      }
      mesh.count = index;
      if (index > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        if (focus && visibleRadius !== undefined) {
          const radius = visibleRadius + 16;
          if (!mesh.boundingSphere) {
            mesh.boundingSphere = new Sphere(
              new Vector3(focus.x, 0, focus.z),
              radius,
            );
          } else {
            mesh.boundingSphere.center.set(focus.x, 0, focus.z);
            mesh.boundingSphere.radius = radius;
          }
          mesh.frustumCulled = true;
        } else {
          mesh.frustumCulled = false;
        }
      } else {
        mesh.frustumCulled = true;
      }
    }
  }, [color, dummy, focus?.x, focus?.z, visibleRadius, visibleRocks]);

  useEffect(
    () => () => {
      geometries.forEach((geometry) => geometry.dispose());
      material.dispose();
    },
    [geometries, material],
  );

  return (
    <group name="arena-obstacles">
      {geometries.map((geometry, variant) => (
        <instancedMesh
          key={variant}
          ref={(mesh) => {
            meshes.current[variant] = mesh;
          }}
          args={[geometry, material, Math.max(1, variantCounts[variant])]}
          castShadow
          receiveShadow
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
