// packages/models/src/environment/components/grass-patch-field.tsx
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ObstacleVisual, RoadClearance, TerrainSampler } from "../types";
import { getObstacleXZRadius } from "./obstacle-utils";
import type { CircleXZ } from "./obstacle-utils";

const ROAD_EDGE_MARGIN = 2;
const BOUND_MARGIN = 2;
const OBSTACLE_PAD = 1.2;
const MAX_GRASS_TILE_CACHE = 512;

const GRASS_PALETTE = [
  new THREE.Color("#8b8d52"), // dry olive
  new THREE.Color("#a89b68"), // pale straw
  new THREE.Color("#737c4d"), // dusty sage
  new THREE.Color("#968856"), // sun-cured grass
] as const;

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const GRASS_DUMMY = new THREE.Object3D();
const GROUND_NORMAL = new THREE.Vector3();
const TILT_QUAT = new THREE.Quaternion();
const YAW_QUAT = new THREE.Quaternion();

export type GrassPatchFieldHandle = {
  scatter: (centerX: number, centerZ: number) => void;
};

type GrassPatchFieldProps = {
  initialCenterX: number;
  initialCenterZ: number;
  terrain: TerrainSampler;
  obstacles?: readonly ObstacleVisual[];
  roads?: Pick<RoadClearance, "distanceToRoad">;
  roadWidth?: number;
  bound?: number;
  areaSize?: number;
  count?: number;
  seed?: number;
};

type CachedGrassTuft = {
  matrix: THREE.Matrix4;
  color: THREE.Color;
};

type GrassCacheContext = {
  terrain: TerrainSampler;
  obstacleKey: string;
  roads: Pick<RoadClearance, "distanceToRoad"> | undefined;
  roadClearance: number;
  bound: number | undefined;
  areaSize: number;
  count: number;
  seed: number;
};

function tileSeed(tx: number, tz: number, seed: number): number {
  let h =
    (Math.imul(tx, 374761393) ^
      Math.imul(tz, 668265263) ^
      Math.imul(seed, 2246822519)) >>>
    0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return (h ^ (h >>> 16)) >>> 0 || 17;
}

function createCurvedBladeGeometry(
  baseWidth: number,
  height: number,
  archAmount: number,
  segments = 4,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];

  for (let s = 0; s <= segments; s++) {
    const t = s / segments; // 0 at base, 1 at tip
    const taper = Math.max(0.08, 1 - Math.pow(t, 1.35) * 0.92);
    const halfW = baseWidth * 0.5 * taper;
    const y = t * height - Math.pow(t, 2.2) * archAmount * 0.35;
    const z = Math.pow(t, 1.85) * archAmount;

    positions.push(-halfW, y, z);
    positions.push(halfW, y, z);

    if (s < segments) {
      const row = s * 2;
      const next = (s + 1) * 2;
      indices.push(row, row + 1, next);
      indices.push(row + 1, next + 1, next);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function createDesertTuftGeometry(): THREE.BufferGeometry {
  const bladeConfigs: Array<{
    pos: [number, number, number];
    rot: [number, number, number];
    scale: [number, number, number];
    arch: number;
  }> = [
    // Inner upright shoots
    {
      pos: [0, 0, 0],
      rot: [0.06, 0.2, 0.04],
      scale: [1.0, 1.05, 1.0],
      arch: 0.14,
    },
    {
      pos: [0.03, 0, 0.02],
      rot: [-0.08, 1.4, 0.09],
      scale: [0.9, 0.95, 0.9],
      arch: 0.16,
    },
    {
      pos: [-0.03, 0, -0.02],
      rot: [0.09, 2.7, -0.08],
      scale: [0.85, 0.9, 0.85],
      arch: 0.15,
    },
    // Outer arching blades
    {
      pos: [0.07, 0, 0.04],
      rot: [0.22, 0.85, 0.18],
      scale: [1.05, 0.85, 1.05],
      arch: 0.28,
    },
    {
      pos: [-0.07, 0, 0.05],
      rot: [0.25, 2.15, -0.2],
      scale: [1.0, 0.8, 1.0],
      arch: 0.26,
    },
    {
      pos: [0.02, 0, -0.07],
      rot: [0.2, 3.6, -0.12],
      scale: [0.95, 0.76, 0.95],
      arch: 0.25,
    },
    {
      pos: [-0.05, 0, -0.05],
      rot: [0.18, 4.9, 0.16],
      scale: [0.9, 0.72, 0.9],
      arch: 0.24,
    },
    {
      pos: [0.08, 0, -0.03],
      rot: [0.24, 5.7, 0.14],
      scale: [0.85, 0.68, 0.85],
      arch: 0.22,
    },
  ];

  const parts = bladeConfigs.map(({ pos, rot, scale, arch }) => {
    const blade = createCurvedBladeGeometry(0.055, 0.48, arch, 2);
    const euler = new THREE.Euler(rot[0], rot[1], rot[2], "YXZ");
    const quat = new THREE.Quaternion().setFromEuler(euler);
    const vecPos = new THREE.Vector3(pos[0], pos[1], pos[2]);
    const vecScale = new THREE.Vector3(scale[0], scale[1], scale[2]);
    const mat = new THREE.Matrix4().compose(vecPos, quat, vecScale);

    blade.applyMatrix4(mat);
    const nonIndexed = blade.index ? blade.toNonIndexed() : blade;
    if (blade !== nonIndexed) {
      blade.dispose();
    }
    if (!nonIndexed.getAttribute("normal")) {
      nonIndexed.computeVertexNormals();
    }
    return nonIndexed;
  });

  const merged = mergeGeometries(parts, false);
  parts.forEach((part) => part.dispose());

  if (!merged) {
    throw new Error("Failed to merge desert tuft geometry");
  }
  return merged;
}

const EMPTY_TUFTS: readonly CachedGrassTuft[] = [];

export const GrassPatchField = forwardRef<
  GrassPatchFieldHandle,
  GrassPatchFieldProps
>(function GrassPatchField(
  {
    initialCenterX,
    initialCenterZ,
    terrain,
    obstacles = [],
    roads,
    roadWidth = 0,
    bound,
    areaSize = 180,
    count = 900,
    seed = 17,
  },
  ref,
) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const centerRef = useRef({ x: initialCenterX, z: initialCenterZ });
  const tileCacheRef = useRef<Map<string, readonly CachedGrassTuft[]>>(
    new Map(),
  );
  const cacheContextRef = useRef<GrassCacheContext | null>(null);

  const geometry = useMemo(() => createDesertTuftGeometry(), []);
  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.9,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    mat.customProgramCacheKey = () => "grass-distance-fade-v1";
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 instWorldPos = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float instDist = distance(cameraPosition, instWorldPos);
          float distFade = 1.0 - smoothstep(65.0, 105.0, instDist);
          transformed *= distFade;
        #endif`,
      );
    };
    return mat;
  }, []);

  const parsedObstacles = useMemo(
    () =>
      obstacles
        .map(getObstacleXZRadius)
        .filter((obstacle): obstacle is CircleXZ => obstacle !== null),
    [obstacles],
  );
  const obstacleKey = useMemo(
    () =>
      parsedObstacles
        .map(({ x, z, radius }) =>
          `${x.toFixed(2)}:${z.toFixed(2)}:${radius.toFixed(2)}`,
        )
        .join("|"),
    [parsedObstacles],
  );

  const tileSize = Math.max(20, areaSize * 0.25);
  const gridSpan = Math.max(1, Math.round(areaSize / tileSize));
  const tuftsPerTile = Math.max(1, Math.ceil(count / (gridSpan * gridSpan)));
  const roadClearance = roadWidth / 2 + ROAD_EDGE_MARGIN;

  const buildTile = (tx: number, tz: number): readonly CachedGrassTuft[] => {
    const minX = tx * tileSize;
    const minZ = tz * tileSize;
    const maxX = minX + tileSize;
    const maxZ = minZ + tileSize;

    if (bound !== undefined) {
      const limit = bound - BOUND_MARGIN;
      if (maxX < -limit || minX > limit || maxZ < -limit || minZ > limit) {
        return EMPTY_TUFTS;
      }
    }

    const tileObstacles: CircleXZ[] = [];
    for (let j = 0; j < parsedObstacles.length; j += 1) {
      const obstacle = parsedObstacles[j];
      const pad = obstacle.radius + OBSTACLE_PAD;
      if (
        obstacle.x + pad < minX ||
        obstacle.x - pad > maxX ||
        obstacle.z + pad < minZ ||
        obstacle.z - pad > maxZ
      ) {
        continue;
      }
      tileObstacles.push(obstacle);
    }

    let state = tileSeed(tx, tz, seed);
    const rand = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 0xffffffff;
    };

    const eps = 1.0;
    const tufts: CachedGrassTuft[] = [];

    for (let i = 0; i < tuftsPerTile; i += 1) {
      const wx = minX + rand() * tileSize;
      const wz = minZ + rand() * tileSize;
      const yaw = rand() * Math.PI * 2;
      const scaleXZ = 0.55 + rand() * 1.15;
      const scaleY = 0.5 + rand() * 1.15;
      const paletteIndex = Math.floor(rand() * GRASS_PALETTE.length);
      const shadeShift = (rand() - 0.5) * 0.12;
      const satShift = (rand() - 0.5) * 0.05;

      if (
        bound !== undefined &&
        (Math.abs(wx) > bound - BOUND_MARGIN ||
          Math.abs(wz) > bound - BOUND_MARGIN)
      ) {
        continue;
      }

      let insideObstacle = false;
      for (let j = 0; j < tileObstacles.length; j += 1) {
        const obstacle = tileObstacles[j];
        const dx = wx - obstacle.x;
        const dz = wz - obstacle.z;
        const pad = obstacle.radius + OBSTACLE_PAD;
        if (dx * dx + dz * dz < pad * pad) {
          insideObstacle = true;
          break;
        }
      }
      if (insideObstacle) continue;

      if (roads !== undefined && roads.distanceToRoad(wx, wz) < roadClearance) {
        continue;
      }

      const wy = terrain.getHeight(wx, wz);
      const hL = terrain.getHeight(wx - eps, wz);
      const hR = terrain.getHeight(wx + eps, wz);
      const hD = terrain.getHeight(wx, wz - eps);
      const hU = terrain.getHeight(wx, wz + eps);
      GROUND_NORMAL.set(hL - hR, 2 * eps, hD - hU).normalize();
      if (GROUND_NORMAL.y < 0.72) continue;

      GRASS_DUMMY.position.set(wx, wy - 0.02, wz);
      TILT_QUAT.setFromUnitVectors(UP_AXIS, GROUND_NORMAL);
      YAW_QUAT.setFromAxisAngle(UP_AXIS, yaw);
      GRASS_DUMMY.quaternion.copy(TILT_QUAT).multiply(YAW_QUAT);
      GRASS_DUMMY.scale.set(scaleXZ, scaleY, scaleXZ);
      GRASS_DUMMY.updateMatrix();

      const color = GRASS_PALETTE[paletteIndex].clone();
      color.offsetHSL(0, satShift, shadeShift);

      tufts.push({
        matrix: GRASS_DUMMY.matrix.clone(),
        color,
      });
    }

    return tufts.length > 0 ? tufts : EMPTY_TUFTS;
  };

  const scatterAround = (originX: number, originZ: number) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    centerRef.current = { x: originX, z: originZ };

    const prev = cacheContextRef.current;
    if (
      !prev ||
      prev.terrain !== terrain ||
      prev.obstacleKey !== obstacleKey ||
      prev.roads !== roads ||
      prev.roadClearance !== roadClearance ||
      prev.bound !== bound ||
      prev.areaSize !== areaSize ||
      prev.count !== count ||
      prev.seed !== seed
    ) {
      tileCacheRef.current.clear();
      cacheContextRef.current = {
        terrain,
        obstacleKey,
        roads,
        roadClearance,
        bound,
        areaSize,
        count,
        seed,
      };
    }

    const tileCache = tileCacheRef.current;
    const halfSpan = (gridSpan * tileSize) * 0.5;
    const startTx = Math.round((originX - halfSpan) / tileSize);
    const startTz = Math.round((originZ - halfSpan) / tileSize);

    let activeCount = 0;

    for (let dz = 0; dz < gridSpan && activeCount < count; dz += 1) {
      const tz = startTz + dz;
      for (let dx = 0; dx < gridSpan && activeCount < count; dx += 1) {
        const tx = startTx + dx;
        const key = `${tx}:${tz}`;
        let tufts = tileCache.get(key);
        if (tufts === undefined) {
          tufts = buildTile(tx, tz);
          if (tileCache.size >= MAX_GRASS_TILE_CACHE) {
            const oldest = tileCache.keys().next().value;
            if (oldest !== undefined) tileCache.delete(oldest);
          }
          tileCache.set(key, tufts);
        }

        for (let i = 0; i < tufts.length && activeCount < count; i += 1) {
          const tuft = tufts[i];
          mesh.setMatrixAt(activeCount, tuft.matrix);
          mesh.setColorAt(activeCount, tuft.color);
          activeCount += 1;
        }
      }
    }

    mesh.count = activeCount;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    const centerY = terrain.getHeight(originX, originZ) + 2;
    const fieldRadius = gridSpan * tileSize * Math.SQRT1_2 + 2;
    if (!mesh.boundingSphere) {
      mesh.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(originX, centerY, originZ),
        fieldRadius,
      );
    } else {
      mesh.boundingSphere.center.set(originX, centerY, originZ);
      mesh.boundingSphere.radius = fieldRadius;
    }
    mesh.frustumCulled = activeCount > 0;
  };

  useImperativeHandle(ref, () => ({
    scatter: (nextCenterX, nextCenterZ) =>
      scatterAround(nextCenterX, nextCenterZ),
  }));

  useEffect(() => {
    scatterAround(centerRef.current.x, centerRef.current.z);
  }, [
    terrain,
    obstacleKey,
    roads,
    roadClearance,
    bound,
    areaSize,
    count,
    seed,
  ]);

  useEffect(() => {
    return () => {
      tileCacheRef.current.clear();
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, count]}
      frustumCulled={false}
      receiveShadow
    />
  );
});
