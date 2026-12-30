// packages/models/src/environment/components/ground-clutter-field.tsx
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from "react";
import * as THREE from "three";
import type { ObstacleVisual, RoadClearance, TerrainSampler } from "../types";
import { getObstacleXZRadius } from "./obstacle-utils";
import type { CircleXZ } from "./obstacle-utils";

const ROAD_EDGE_MARGIN = 1.4;
const BOUND_MARGIN = 2;
const OBSTACLE_PAD = 1.2;
const MAX_CLUTTER_TILE_CACHE = 512;

const ROCK_PALETTE = [
  new THREE.Color("#9e7e5c"), // warm sandstone
  new THREE.Color("#88694b"), // sun-baked ochre rock
  new THREE.Color("#735a45"), // desert shale
  new THREE.Color("#b0916d"), // pale weathered limestone
] as const;

const UP_AXIS = new THREE.Vector3(0, 1, 0);
const CLUTTER_DUMMY = new THREE.Object3D();
const GROUND_NORMAL = new THREE.Vector3();
const TILT_QUAT = new THREE.Quaternion();
const YAW_QUAT = new THREE.Quaternion();

export type GroundClutterFieldHandle = {
  scatter: (centerX: number, centerZ: number) => void;
};

type GroundClutterFieldProps = {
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

type CachedClutterPiece = {
  matrix: THREE.Matrix4;
  color: THREE.Color;
};

type ClutterCacheContext = {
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
  return (h ^ (h >>> 16)) >>> 0 || 29;
}

/**
 * Low-poly stylized angular desert rock / pebble (20 triangles, flat-shaded).
 */
function createAngularPebbleGeometry(): THREE.BufferGeometry {
  const base = new THREE.IcosahedronGeometry(0.45, 0);
  const geom = base.index ? base.toNonIndexed() : base;
  if (geom !== base) base.dispose();

  const pos = geom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i += 1) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    // Flatten base slightly and facet asymmetrically like weathered desert stones
    const hash = Math.sin(x * 19.3 + y * 31.7 + z * 47.1);
    const jitter = 0.86 + (hash * 0.5 + 0.5) * 0.28;
    x *= 1.15 * jitter;
    z *= 0.96 * jitter;
    y = y < 0 ? y * 0.42 : y * 0.72 * jitter;
    pos.setXYZ(i, x, y + 0.12, z);
  }
  pos.needsUpdate = true;
  geom.computeVertexNormals();
  return geom;
}

const EMPTY_PIECES: readonly CachedClutterPiece[] = [];

export const GroundClutterField = forwardRef<
  GroundClutterFieldHandle,
  GroundClutterFieldProps
>(function GroundClutterField(
  {
    initialCenterX,
    initialCenterZ,
    terrain,
    obstacles = [],
    roads,
    roadWidth = 0,
    bound,
    areaSize = 180,
    count = 640,
    seed = 41,
  },
  ref,
) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const centerRef = useRef({ x: initialCenterX, z: initialCenterZ });
  const tileCacheRef = useRef<Map<string, readonly CachedClutterPiece[]>>(
    new Map(),
  );
  const cacheContextRef = useRef<ClutterCacheContext | null>(null);

  const geometry = useMemo(() => createAngularPebbleGeometry(), []);
  const material = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    });
    mat.customProgramCacheKey = () => "clutter-distance-fade-v1";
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

  const roadClearance = roadWidth > 0 ? roadWidth * 0.5 + ROAD_EDGE_MARGIN : 0;

  const scatterAround = (originX: number, originZ: number) => {
    centerRef.current = { x: originX, z: originZ };
    const mesh = meshRef.current;
    if (!mesh) return;

    const prevCtx = cacheContextRef.current;
    if (
      !prevCtx ||
      prevCtx.terrain !== terrain ||
      prevCtx.obstacleKey !== obstacleKey ||
      prevCtx.roads !== roads ||
      prevCtx.roadClearance !== roadClearance ||
      prevCtx.bound !== bound ||
      prevCtx.areaSize !== areaSize ||
      prevCtx.count !== count ||
      prevCtx.seed !== seed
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

    const tileSize = Math.max(20, areaSize * 0.25);
    const gridSpan = Math.max(1, Math.round(areaSize / tileSize));
    const perTileQuota = Math.max(
      1,
      Math.ceil(count / (gridSpan * gridSpan)),
    );
    const halfSpan = Math.floor(gridSpan / 2);
    const centerTx = Math.round(originX / tileSize);
    const centerTz = Math.round(originZ / tileSize);
    const startTx = centerTx - halfSpan;
    const startTz = centerTz - halfSpan;
    const tileCache = tileCacheRef.current;

    const buildTile = (tx: number, tz: number): readonly CachedClutterPiece[] => {
      const tileMinX = tx * tileSize - tileSize * 0.5;
      const tileMinZ = tz * tileSize - tileSize * 0.5;

      if (bound !== undefined) {
        const limit = bound - BOUND_MARGIN;
        if (
          tileMinX + tileSize < -limit ||
          tileMinX > limit ||
          tileMinZ + tileSize < -limit ||
          tileMinZ > limit
        ) {
          return EMPTY_PIECES;
        }
      }

      const pieces: CachedClutterPiece[] = [];
      let s = tileSeed(tx, tz, seed);
      const next = () => {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        return s / 0x100000000;
      };

      const maxAttempts = perTileQuota * 3;
      let attempts = 0;

      while (pieces.length < perTileQuota && attempts < maxAttempts) {
        attempts += 1;
        const x = tileMinX + next() * tileSize;
        const z = tileMinZ + next() * tileSize;

        if (bound !== undefined) {
          const limit = bound - BOUND_MARGIN;
          if (Math.abs(x) > limit || Math.abs(z) > limit) continue;
        }

        if (
          roads &&
          roadClearance > 0 &&
          roads.distanceToRoad(x, z) < roadClearance
        ) {
          continue;
        }

        let blocked = false;
        for (let o = 0; o < parsedObstacles.length; o += 1) {
          const ob = parsedObstacles[o];
          const minDist = ob.radius + OBSTACLE_PAD;
          const dx = x - ob.x;
          const dz = z - ob.z;
          if (dx * dx + dz * dz < minDist * minDist) {
            blocked = true;
            break;
          }
        }
        if (blocked) continue;

        const y = terrain.getHeight(x, z);
        const hL = terrain.getHeight(x - 0.5, z);
        const hR = terrain.getHeight(x + 0.5, z);
        const hD = terrain.getHeight(x, z - 0.5);
        const hU = terrain.getHeight(x, z + 0.5);
        GROUND_NORMAL.set(hL - hR, 1, hD - hU).normalize();

        TILT_QUAT.setFromUnitVectors(UP_AXIS, GROUND_NORMAL);
        YAW_QUAT.setFromAxisAngle(UP_AXIS, next() * Math.PI * 2);

        // Mix of small pebbles (common) and knee-high desert rocks (rarer)
        const r = next();
        const baseScale =
          r < 0.72 ? 0.28 + next() * 0.45 : 0.75 + next() * 0.65;
        const scaleX = baseScale * (0.85 + next() * 0.35);
        const scaleY = baseScale * (0.6 + next() * 0.45);
        const scaleZ = baseScale * (0.85 + next() * 0.35);

        CLUTTER_DUMMY.position.set(x, y - 0.04 * baseScale, z);
        CLUTTER_DUMMY.quaternion.copy(TILT_QUAT).multiply(YAW_QUAT);
        CLUTTER_DUMMY.scale.set(scaleX, scaleY, scaleZ);
        CLUTTER_DUMMY.updateMatrix();

        const baseColor =
          ROCK_PALETTE[Math.floor(next() * ROCK_PALETTE.length)];
        const color = baseColor.clone();
        color.offsetHSL(
          (next() - 0.5) * 0.02,
          (next() - 0.5) * 0.05,
          (next() - 0.5) * 0.08,
        );

        pieces.push({
          matrix: CLUTTER_DUMMY.matrix.clone(),
          color,
        });
      }

      return pieces;
    };

    let activeCount = 0;

    for (let dz = 0; dz < gridSpan && activeCount < count; dz += 1) {
      const tz = startTz + dz;
      for (let dx = 0; dx < gridSpan && activeCount < count; dx += 1) {
        const tx = startTx + dx;
        const key = `${tx}:${tz}`;
        let pieces = tileCache.get(key);
        if (pieces === undefined) {
          pieces = buildTile(tx, tz);
          if (tileCache.size >= MAX_CLUTTER_TILE_CACHE) {
            const oldest = tileCache.keys().next().value;
            if (oldest !== undefined) tileCache.delete(oldest);
          }
          tileCache.set(key, pieces);
        }

        for (let i = 0; i < pieces.length && activeCount < count; i += 1) {
          const piece = pieces[i];
          mesh.setMatrixAt(activeCount, piece.matrix);
          mesh.setColorAt(activeCount, piece.color);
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
      castShadow={false}
      receiveShadow
      frustumCulled={false}
    />
  );
});
