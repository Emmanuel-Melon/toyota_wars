// packages/models/src/environment/components/trees/tree-field.tsx
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import * as THREE from "three";
import type {
  ObstacleVisual,
  RoadClearance,
  TerrainSampler,
} from "../../types";
import { getObstacleXZRadius } from "../obstacle-utils";
import type { CircleXZ } from "../obstacle-utils";
import {
  placeTreeInCell,
  TREE_DEFAULTS,
  TREE_FIELD_CLEARANCE,
} from "./tree-placement";
import { TREE_SPECIES_IDS } from "./tree-species";
import type { TreeSpeciesId } from "./tree-species";
import { loadTreePackGltf, type LoadedTreePack } from "./tree-gltf";

const DEFAULT_TREES_MODEL_URL = "/models/trees/trees.glb";
const EMPTY: readonly never[] = [];
const MAX_TREE_CELL_CACHE = 4096;
/**
 * Maximum Chebyshev cell radius around the snapped tree center that casts
 * trunk shadows. With default cellSize = 26 and snapStep = 104, radius 5
 * covers ±143 m, always enclosing the ±80 m directional shadow frustum
 * while cutting out ~73% of distant trunk shadow instances.
 */
const SHADOW_CELL_RADIUS = 5;

// Subtle near-white tints for Blender GLB trees that already carry authored color textures.
const GLB_TRUNK_TINTS = [
  new THREE.Color("#e6e1d6"),
  new THREE.Color("#ffffff"),
] as const;
const GLB_CANOPY_TINTS = [
  new THREE.Color("#dce2ce"),
  new THREE.Color("#ffffff"),
] as const;

const TREE_NORMAL = new THREE.Vector3();
const TREE_DUMMY = new THREE.Object3D();

export type TreeFieldHandle = {
  scatter: (centerX: number, centerZ: number) => void;
};

type TreeFieldProps = {
  initialCenterX: number;
  initialCenterZ: number;
  terrain: TerrainSampler;
  obstacles?: readonly ObstacleVisual[];
  /** Extra no-tree zones: structure footprints, spawn areas, etc. */
  clearings?: readonly CircleXZ[];
  roads?: Pick<RoadClearance, "distanceToRoad">;
  roadWidth?: number;
  bound?: number;
  cellSize?: number;
  cellRadius?: number;
  density?: number;
  seed?: number;
  /** URL to the 5-species Blender tree pack `.glb` (`Acacia_A/B/C` + `Shade_A/B`). */
  treesModelUrl?: string;
};

type SpeciesMeshes = {
  trunkNear: THREE.InstancedMesh | null;
  trunkFar: THREE.InstancedMesh | null;
  canopy: THREE.InstancedMesh | null;
};

type CachedTreeCell = {
  species: TreeSpeciesId;
  matrix: THREE.Matrix4;
  trunkColor: THREE.Color;
  canopyColor: THREE.Color;
};

type TreeCacheContext = {
  terrain: TerrainSampler;
  blockerKey: string;
  roads: Pick<RoadClearance, "distanceToRoad"> | undefined;
  roadClearance: number;
  bound: number | undefined;
  cellSize: number;
  density: number;
  seed: number;
};

function updateInstancedMeshBounds(
  mesh: THREE.InstancedMesh | null,
  count: number,
  centerX: number,
  centerY: number,
  centerZ: number,
  radius: number,
): void {
  if (!mesh) return;
  mesh.count = count;
  if (count > 0) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  if (!mesh.boundingSphere) {
    mesh.boundingSphere = new THREE.Sphere(
      new THREE.Vector3(centerX, centerY, centerZ),
      radius,
    );
  } else {
    mesh.boundingSphere.center.set(centerX, centerY, centerZ);
    mesh.boundingSphere.radius = radius;
  }
  mesh.frustumCulled = count > 0;
}

export const TreeField = forwardRef<TreeFieldHandle, TreeFieldProps>(
  function TreeField(
    {
      initialCenterX,
      initialCenterZ,
      terrain,
      obstacles = EMPTY,
      clearings = EMPTY,
      roads,
      roadWidth = 0,
      bound,
      cellSize = TREE_DEFAULTS.cellSize,
      cellRadius = TREE_DEFAULTS.cellRadius,
      density = TREE_DEFAULTS.density,
      seed = TREE_DEFAULTS.seed,
      treesModelUrl = DEFAULT_TREES_MODEL_URL,
    },
    ref,
  ) {
    const centerRef = useRef({ x: initialCenterX, z: initialCenterZ });
    const cellCacheRef = useRef<Map<string, CachedTreeCell | null>>(new Map());
    const cacheContextRef = useRef<TreeCacheContext | null>(null);
    const [treePack, setTreePack] = useState<LoadedTreePack | null>(null);

    useEffect(() => {
      if (!treesModelUrl) {
        setTreePack(null);
        return;
      }
      let cancelled = false;
      loadTreePackGltf(treesModelUrl)
        .then((loaded) => {
          if (!cancelled) setTreePack(loaded);
        })
        .catch((error) => {
          console.warn(`[TreeField] Failed to load ${treesModelUrl}:`, error);
        });
      return () => {
        cancelled = true;
      };
    }, [treesModelUrl]);

    const meshes = useRef(
      Object.fromEntries(
        TREE_SPECIES_IDS.map((id) => [
          id,
          { trunkNear: null, trunkFar: null, canopy: null },
        ]),
      ) as Record<TreeSpeciesId, SpeciesMeshes>,
    );

    const capacity = (2 * cellRadius + 1) ** 2; // at most one tree per cell
    const nearRadius = Math.min(cellRadius, SHADOW_CELL_RADIUS);
    const nearCapacity = (2 * nearRadius + 1) ** 2;
    const farCapacity = Math.max(1, capacity - nearCapacity);

    const blockers = useMemo(() => {
      const fromObstacles = obstacles
        .map(getObstacleXZRadius)
        .filter((c): c is CircleXZ => c !== null);
      return [...fromObstacles, ...clearings];
    }, [obstacles, clearings]);

    const blockerKey = useMemo(
      () =>
        blockers
          .map(({ x, z, radius }) =>
            `${x.toFixed(2)}:${z.toFixed(2)}:${radius.toFixed(2)}`,
          )
          .join("|"),
      [blockers],
    );

    const roadClearance =
      roadWidth / 2 +
      TREE_FIELD_CLEARANCE.roadEdgeMargin +
      TREE_FIELD_CLEARANCE.roadCanopyMargin;

    const scatterAround = (centerX: number, centerZ: number) => {
      centerRef.current = { x: centerX, z: centerZ };
      if (!treePack) return;

      const prev = cacheContextRef.current;
      if (
        !prev ||
        prev.terrain !== terrain ||
        prev.blockerKey !== blockerKey ||
        prev.roads !== roads ||
        prev.roadClearance !== roadClearance ||
        prev.bound !== bound ||
        prev.cellSize !== cellSize ||
        prev.density !== density ||
        prev.seed !== seed
      ) {
        cellCacheRef.current.clear();
        cacheContextRef.current = {
          terrain,
          blockerKey,
          roads,
          roadClearance,
          bound,
          cellSize,
          density,
          seed,
        };
      }

      const cellCache = cellCacheRef.current;
      const eps = TREE_FIELD_CLEARANCE.normalEpsilon;

      const accept = (x: number, z: number, trunkRadius: number) => {
        if (bound !== undefined) {
          const limit =
            bound - TREE_FIELD_CLEARANCE.boundMargin - trunkRadius;
          if (Math.abs(x) > limit || Math.abs(z) > limit) return false;
        }
        if (roads && roads.distanceToRoad(x, z) < roadClearance) return false;
        for (const b of blockers) {
          const pad = b.radius + TREE_FIELD_CLEARANCE.blockerPad;
          const dx = x - b.x;
          const dz = z - b.z;
          if (dx * dx + dz * dz < pad * pad) return false;
        }
        TREE_NORMAL.set(
          terrain.getHeight(x - eps, z) - terrain.getHeight(x + eps, z),
          2 * eps,
          terrain.getHeight(x, z - eps) - terrain.getHeight(x, z + eps),
        ).normalize();
        return TREE_NORMAL.y >= TREE_FIELD_CLEARANCE.minGroundNormalY;
      };

      const nearCounts = Object.fromEntries(
        TREE_SPECIES_IDS.map((id) => [id, 0]),
      ) as Record<TreeSpeciesId, number>;
      const farCounts = Object.fromEntries(
        TREE_SPECIES_IDS.map((id) => [id, 0]),
      ) as Record<TreeSpeciesId, number>;
      const canopyCounts = Object.fromEntries(
        TREE_SPECIES_IDS.map((id) => [id, 0]),
      ) as Record<TreeSpeciesId, number>;

      const baseX = Math.round(centerX / cellSize);
      const baseZ = Math.round(centerZ / cellSize);

      for (let iz = baseZ - cellRadius; iz <= baseZ + cellRadius; iz += 1) {
        const dz = Math.abs(iz - baseZ);
        for (let ix = baseX - cellRadius; ix <= baseX + cellRadius; ix += 1) {
          const key = `${ix}:${iz}`;
          let entry = cellCache.get(key);
          if (entry === undefined) {
            const p = placeTreeInCell({
              ix,
              iz,
              cellSize,
              density,
              seed,
              accept,
            });
            if (p) {
              TREE_DUMMY.position.set(
                p.x,
                terrain.getHeight(p.x, p.z) - 0.08,
                p.z,
              );
              TREE_DUMMY.rotation.set(0, p.yaw, 0);
              TREE_DUMMY.scale.setScalar(p.scale);
              TREE_DUMMY.updateMatrix();
              entry = {
                species: p.species,
                matrix: TREE_DUMMY.matrix.clone(),
                trunkColor: GLB_TRUNK_TINTS[0]
                  .clone()
                  .lerp(GLB_TRUNK_TINTS[1], p.tint),
                canopyColor: GLB_CANOPY_TINTS[0]
                  .clone()
                  .lerp(GLB_CANOPY_TINTS[1], p.tint),
              };
            } else {
              entry = null;
            }
            if (cellCache.size >= MAX_TREE_CELL_CACHE) {
              const oldest = cellCache.keys().next().value;
              if (oldest !== undefined) cellCache.delete(oldest);
            }
            cellCache.set(key, entry);
          }

          if (!entry) continue;
          const targetId: TreeSpeciesId = entry.species;
          if (!treePack.species[targetId]) continue;

          const slot = meshes.current[targetId];
          const canopyIndex = canopyCounts[targetId];
          if (slot.canopy && canopyIndex < capacity) {
            canopyCounts[targetId] += 1;
            slot.canopy.setMatrixAt(canopyIndex, entry.matrix);
            slot.canopy.setColorAt(canopyIndex, entry.canopyColor);
          }

          const ring = Math.max(Math.abs(ix - baseX), dz);
          if (ring <= nearRadius) {
            const idx = nearCounts[targetId];
            if (slot.trunkNear && idx < nearCapacity) {
              nearCounts[targetId] += 1;
              slot.trunkNear.setMatrixAt(idx, entry.matrix);
              slot.trunkNear.setColorAt(idx, entry.trunkColor);
            }
          } else {
            const idx = farCounts[targetId];
            if (slot.trunkFar && idx < farCapacity) {
              farCounts[targetId] += 1;
              slot.trunkFar.setMatrixAt(idx, entry.matrix);
              slot.trunkFar.setColorAt(idx, entry.trunkColor);
            }
          }
        }
      }

      const nearFieldRadius = (nearRadius + 0.5) * cellSize * Math.SQRT2 + 12;
      const fieldRadius = (cellRadius + 0.5) * cellSize * Math.SQRT2 + 12;
      const centerY = terrain.getHeight(centerX, centerZ) + 10;
      for (const id of TREE_SPECIES_IDS) {
        const { trunkNear, trunkFar, canopy } = meshes.current[id];
        updateInstancedMeshBounds(
          trunkNear,
          nearCounts[id],
          centerX,
          centerY,
          centerZ,
          nearFieldRadius,
        );
        updateInstancedMeshBounds(
          trunkFar,
          farCounts[id],
          centerX,
          centerY,
          centerZ,
          fieldRadius,
        );
        updateInstancedMeshBounds(
          canopy,
          canopyCounts[id],
          centerX,
          centerY,
          centerZ,
          fieldRadius,
        );
      }
    };

    useImperativeHandle(ref, () => ({
      scatter: (x, z) => scatterAround(x, z),
    }));

    useEffect(() => {
      scatterAround(centerRef.current.x, centerRef.current.z);
    }, [
      terrain,
      blockerKey,
      roads,
      roadClearance,
      bound,
      cellSize,
      cellRadius,
      density,
      seed,
      treePack,
    ]);

    useEffect(() => {
      return () => {
        cellCacheRef.current.clear();
      };
    }, []);

    const bind =
      (id: TreeSpeciesId, part: keyof SpeciesMeshes) =>
      (mesh: THREE.InstancedMesh | null) => {
        meshes.current[id][part] = mesh;
      };

    if (!treePack) {
      return <group name="tree-field" />;
    }

    return (
      <group name="tree-field">
        {TREE_SPECIES_IDS.map((id) => {
          const glbSpecies = treePack.species[id];
          if (!glbSpecies) return null;

          return (
            <group key={id}>
              <instancedMesh
                ref={bind(id, "trunkNear")}
                args={[glbSpecies.trunk, treePack.trunkMaterial, nearCapacity]}
                frustumCulled={false}
                castShadow
                receiveShadow
              />
              {cellRadius > nearRadius && (
                <instancedMesh
                  ref={bind(id, "trunkFar")}
                  args={[glbSpecies.trunk, treePack.trunkMaterial, farCapacity]}
                  frustumCulled={false}
                  receiveShadow
                />
              )}
              <instancedMesh
                ref={bind(id, "canopy")}
                args={[glbSpecies.canopy, treePack.canopyMaterial, capacity]}
                frustumCulled={false}
                receiveShadow
              />
            </group>
          );
        })}
      </group>
    );
  },
);


/**
 * Just got an idea! the vehicles that escort the player on each side should be part of the player's core squad. The player has vehicles that he can switch to and then regular ally vehicles. To give them more personality, we'll have them chat with the player and each other while free roaming or while driving to mission locations. Let's also see if there's a way to label those specific ally vehicles by adding a name or a marker that differentiates it from random ally vehicles.  We can have the last crew member moev behind the player as well! BTW, this shouldn't be a default setting. Some missions might require the player with only one or two crew members or sometimes solo. So, we need to be able to configure who gets to accompany the player.
 */

/**
 * let's also add recon and discovery via probing. For instance the player could deliberitely fire some shots to draw enemies. I'm currently on as mission where i destroyed most enemy vehicles, but there are a few who are scattered and i have to look for them across the map. Probing shouldn't work 100%, because this will make the player spam this feature. We need to make discovery a dynamic process that takes different strategies. We have probing and using the drone. I'm also open to suggestions for more approaches.
 */


/**
 * Next, we need to make the way the vehicle turns more realistic. The vehicle spins 360 if I press the left arrow continously. This shouldn't be happening. The wheels need to be involved in handling turning and if i press left or right without pressing forward or backward, then the vehicle's front wheels will appear to be shifting to that direction but no vehicle movement. 
 */