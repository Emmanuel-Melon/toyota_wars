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
import { TREE_SPECIES, TREE_SPECIES_IDS } from "./tree-species";
import type { TreeSpeciesId } from "./tree-species";
import { createTreeTextures } from "./tree-textures";
import { loadTreeGltf, type LoadedTreeModel } from "./tree-gltf";
import { TreeGeometry } from "../../geometry/tree/tree.types";

const EMPTY: readonly never[] = [];
const MAX_TREE_CELL_CACHE = 4096;
/**
 * Maximum Chebyshev cell radius around the snapped tree center that casts
 * trunk shadows. With default cellSize = 26 and snapStep = 104, radius 5
 * covers ±143 m, always enclosing the ±80 m directional shadow frustum
 * while cutting out ~73% of distant trunk shadow instances.
 */
const SHADOW_CELL_RADIUS = 5;

// Tints multiply the textures, so keep them light. Tune CANOPY_TINTS to your lighting/season.
const TRUNK_TINTS = [
  new THREE.Color("#cfc4b6"),
  new THREE.Color("#f2ece4"),
] as const;
const CANOPY_TINTS = [
  new THREE.Color("#7f8f48"),
  new THREE.Color("#b3aa66"),
] as const;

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

function isAcaciaSpecies(id: TreeSpeciesId): boolean {
  return id === "acaciaA" || id === "acaciaB" || id === "acaciaC";
}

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
  /** Optional URL to a Blender-authored `.glb` acacia model (e.g. `"/acacia.glb"`). */
  acaciaModelUrl?: string;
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
  glbTrunkColor: THREE.Color;
  glbCanopyColor: THREE.Color;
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
      acaciaModelUrl,
    },
    ref,
  ) {
    const centerRef = useRef({ x: initialCenterX, z: initialCenterZ });
    const cellCacheRef = useRef<Map<string, CachedTreeCell | null>>(new Map());
    const cacheContextRef = useRef<TreeCacheContext | null>(null);
    const [acaciaModel, setAcaciaModel] = useState<LoadedTreeModel | null>(null);

    useEffect(() => {
      if (!acaciaModelUrl) {
        setAcaciaModel(null);
        return;
      }
      let cancelled = false;
      loadTreeGltf(acaciaModelUrl)
        .then((loaded) => {
          if (!cancelled) setAcaciaModel(loaded);
        })
        .catch((error) => {
          console.warn(`[TreeField] Failed to load ${acaciaModelUrl}:`, error);
        });
      return () => {
        cancelled = true;
      };
    }, [acaciaModelUrl]);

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

    const assets = useMemo(
      () =>
        Object.fromEntries(
          TREE_SPECIES_IDS.map((id) => [id, TREE_SPECIES[id].create()]),
        ) as Record<TreeSpeciesId, TreeGeometry>,
      [],
    );
    const textures = useMemo(() => createTreeTextures(), []);

    const trunkMaterial = useMemo(
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.barkMap,
          bumpMap: textures.barkBump,
          bumpScale: 1.6,
          roughness: 1,
          metalness: 0,
        }),
      [textures],
    );
    const canopyMaterial = useMemo(
      () =>
        new THREE.MeshStandardMaterial({
          map: textures.leafMap,
          alphaMap: textures.leafAlpha,
          alphaTest: 0.45,
          vertexColors: true, // baked underside/interior darkening
          roughness: 0.85,
          metalness: 0,
          side: THREE.DoubleSide,
        }),
      [textures],
    );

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

    const activeSpeciesIds = useMemo<readonly TreeSpeciesId[]>(
      () =>
        acaciaModel
          ? TREE_SPECIES_IDS.filter(
              (id) => !isAcaciaSpecies(id) || id === "acaciaA",
            )
          : TREE_SPECIES_IDS,
      [acaciaModel],
    );

    const scatterAround = (centerX: number, centerZ: number) => {
      centerRef.current = { x: centerX, z: centerZ };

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
                trunkColor: TRUNK_TINTS[0]
                  .clone()
                  .lerp(TRUNK_TINTS[1], p.tint),
                canopyColor: CANOPY_TINTS[0]
                  .clone()
                  .lerp(CANOPY_TINTS[1], p.tint),
                glbTrunkColor: GLB_TRUNK_TINTS[0]
                  .clone()
                  .lerp(GLB_TRUNK_TINTS[1], p.tint),
                glbCanopyColor: GLB_CANOPY_TINTS[0]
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
          const useGlbAcacia =
            acaciaModel !== null && isAcaciaSpecies(entry.species);
          const targetId: TreeSpeciesId = useGlbAcacia
            ? "acaciaA"
            : entry.species;
          const trunkTint = useGlbAcacia
            ? entry.glbTrunkColor
            : entry.trunkColor;
          const canopyTint = useGlbAcacia
            ? entry.glbCanopyColor
            : entry.canopyColor;

          const slot = meshes.current[targetId];
          const canopyIndex = canopyCounts[targetId];
          if (slot.canopy && canopyIndex < capacity) {
            canopyCounts[targetId] += 1;
            slot.canopy.setMatrixAt(canopyIndex, entry.matrix);
            slot.canopy.setColorAt(canopyIndex, canopyTint);
          }

          const ring = Math.max(Math.abs(ix - baseX), dz);
          if (ring <= nearRadius) {
            const idx = nearCounts[targetId];
            if (slot.trunkNear && idx < nearCapacity) {
              nearCounts[targetId] += 1;
              slot.trunkNear.setMatrixAt(idx, entry.matrix);
              slot.trunkNear.setColorAt(idx, trunkTint);
            }
          } else {
            const idx = farCounts[targetId];
            if (slot.trunkFar && idx < farCapacity) {
              farCounts[targetId] += 1;
              slot.trunkFar.setMatrixAt(idx, entry.matrix);
              slot.trunkFar.setColorAt(idx, trunkTint);
            }
          }
        }
      }

      const nearFieldRadius = (nearRadius + 0.5) * cellSize * Math.SQRT2 + 12;
      const fieldRadius = (cellRadius + 0.5) * cellSize * Math.SQRT2 + 12;
      const centerY = terrain.getHeight(centerX, centerZ) + 10;
      for (const id of activeSpeciesIds) {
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
      acaciaModel,
    ]);

    useEffect(() => {
      return () => {
        cellCacheRef.current.clear();
        TREE_SPECIES_IDS.forEach((id) => {
          assets[id].trunk.dispose();
          assets[id].canopy.dispose();
        });
        trunkMaterial.dispose();
        canopyMaterial.dispose();
        Object.values(textures).forEach((t) => t.dispose());
      };
    }, [assets, trunkMaterial, canopyMaterial, textures]);

    const bind =
      (id: TreeSpeciesId, part: keyof SpeciesMeshes) =>
      (mesh: THREE.InstancedMesh | null) => {
        meshes.current[id][part] = mesh;
      };

    return (
      <group name="tree-field">
        {activeSpeciesIds.map((id) => {
          const useGlb = acaciaModel !== null && id === "acaciaA";
          const trunkGeo = useGlb ? acaciaModel.trunk : assets[id].trunk;
          const canopyGeo = useGlb ? acaciaModel.canopy : assets[id].canopy;
          const trunkMat = useGlb ? acaciaModel.trunkMaterial : trunkMaterial;
          const canopyMat = useGlb
            ? acaciaModel.canopyMaterial
            : canopyMaterial;

          return (
            <group key={`${id}:${useGlb ? "glb" : "proc"}`}>
              <instancedMesh
                ref={bind(id, "trunkNear")}
                args={[trunkGeo, trunkMat, nearCapacity]}
                frustumCulled={false}
                castShadow
                receiveShadow
              />
              {cellRadius > nearRadius && (
                <instancedMesh
                  ref={bind(id, "trunkFar")}
                  args={[trunkGeo, trunkMat, farCapacity]}
                  frustumCulled={false}
                  receiveShadow
                />
              )}
              <instancedMesh
                ref={bind(id, "canopy")}
                args={[canopyGeo, canopyMat, capacity]}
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
