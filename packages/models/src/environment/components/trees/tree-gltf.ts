// packages/models/src/environment/components/trees/tree-gltf.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { TreeSpeciesId } from "./tree-species";

export type LoadedTreeModel = {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  trunkMaterial: THREE.MeshStandardMaterial;
  canopyMaterial: THREE.MeshStandardMaterial;
};

export type LoadedTreePack = {
  species: Partial<
    Record<
      TreeSpeciesId,
      { trunk: THREE.BufferGeometry; canopy: THREE.BufferGeometry }
    >
  >;
  trunkMaterial: THREE.MeshStandardMaterial;
  canopyMaterial: THREE.MeshStandardMaterial;
};

const SPECIES_PREFIX_MAP: readonly {
  prefix: string;
  id: TreeSpeciesId;
}[] = [
  { prefix: "acacia_a", id: "acaciaA" },
  { prefix: "acacia_b", id: "acaciaB" },
  { prefix: "acacia_c", id: "acaciaC" },
  { prefix: "shade_a", id: "shadeA" },
  { prefix: "shade_b", id: "shadeB" },
];

const modelCache = new Map<string, Promise<LoadedTreeModel>>();
const packCache = new Map<string, Promise<LoadedTreePack>>();

function addVertexColor(geometry: THREE.BufferGeometry, shade: number): void {
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade;
    colors[i * 3 + 2] = shade;
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
}

function normalizeGeometry(
  source: THREE.BufferGeometry,
  worldMatrix: THREE.Matrix4,
  keepColor: boolean,
  fallbackShade?: number,
): THREE.BufferGeometry {
  const cloned = source.clone();
  cloned.applyMatrix4(worldMatrix);
  const flat = cloned.index ? cloned.toNonIndexed() : cloned;
  if (flat !== cloned) cloned.dispose();

  if (!flat.attributes.normal) {
    flat.computeVertexNormals();
  }
  if (!flat.attributes.uv) {
    const count = flat.attributes.position.count;
    flat.setAttribute(
      "uv",
      new THREE.BufferAttribute(new Float32Array(count * 2), 2),
    );
  }

  for (const attr of Object.keys(flat.attributes)) {
    if (
      attr !== "position" &&
      attr !== "normal" &&
      attr !== "uv" &&
      attr !== "color"
    ) {
      flat.deleteAttribute(attr);
    }
  }

  if (keepColor) {
    if (!flat.attributes.color) {
      addVertexColor(flat, fallbackShade ?? 1.0);
    }
  } else if (flat.attributes.color) {
    flat.deleteAttribute("color");
  }

  return flat;
}

function canopyTierShade(name: string): number {
  const lower = name.toLowerCase();
  if (lower.includes("crown") || lower.includes("light")) return 1.0;
  if (lower.includes("underside") || lower.includes("dark")) return 0.58;
  return 0.82;
}

function classifyTreeMesh(name: string): "trunk" | "canopy" {
  const lower = name.toLowerCase();
  if (
    lower.includes("canopy") ||
    lower.includes("crown") ||
    lower.includes("leaf") ||
    lower.includes("leaves") ||
    lower.includes("foliage")
  ) {
    return "canopy";
  }
  return "trunk";
}

function resolveSpeciesId(name: string): TreeSpeciesId | null {
  const lower = name.toLowerCase();
  for (const entry of SPECIES_PREFIX_MAP) {
    if (lower.startsWith(entry.prefix) || lower.includes(entry.prefix)) {
      return entry.id;
    }
  }
  return null;
}

function buildSharedTreeMaterials(
  barkMap: THREE.Texture | null,
  barkNormalMap: THREE.Texture | null,
  barkRoughness: number,
  canopyMap: THREE.Texture | null,
  canopyRoughness: number,
): {
  trunkMaterial: THREE.MeshStandardMaterial;
  canopyMaterial: THREE.MeshStandardMaterial;
} {
  const trunkMaterial = new THREE.MeshStandardMaterial({
    map: barkMap,
    normalMap: barkNormalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughness: barkRoughness,
    metalness: 0,
    side: THREE.FrontSide,
  });

  // Enforce alpha-tested MASK rendering (never BLEND) so instanced leaf cards
  // depth-sort accurately with minimal fillrate overdraw.
  const canopyMaterial = new THREE.MeshStandardMaterial({
    map: canopyMap,
    alphaTest: 0.45,
    transparent: false,
    depthWrite: true,
    vertexColors: true,
    roughness: canopyRoughness,
    metalness: 0,
    side: THREE.DoubleSide,
  });

  return { trunkMaterial, canopyMaterial };
}

function disposeUnusedMaterials(
  sourceMaterials: ReadonlySet<THREE.Material>,
  keptTextures: ReadonlySet<THREE.Texture>,
): void {
  for (const mat of sourceMaterials) {
    const std = mat as THREE.MeshStandardMaterial;
    for (const tex of [
      std.map,
      std.normalMap,
      std.roughnessMap,
      std.metalnessMap,
      std.aoMap,
      std.alphaMap,
    ]) {
      if (tex && !keptTextures.has(tex)) tex.dispose();
    }
    mat.dispose();
  }
}

function extractTreePack(root: THREE.Object3D): LoadedTreePack {
  root.updateMatrixWorld(true);

  const buckets = new Map<
    TreeSpeciesId,
    { trunk: THREE.BufferGeometry[]; canopy: THREE.BufferGeometry[] }
  >();
  const sourceMaterials = new Set<THREE.Material>();

  let barkMap: THREE.Texture | null = null;
  let barkNormalMap: THREE.Texture | null = null;
  let barkRoughness = 0.92;
  let canopyMap: THREE.Texture | null = null;
  let canopyRoughness = 0.86;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;

    const mat = Array.isArray(mesh.material)
      ? mesh.material[0]
      : mesh.material;
    if (mat) sourceMaterials.add(mat);

    const meshName = mesh.name || mesh.geometry.name || "";
    const speciesId = resolveSpeciesId(meshName);
    if (!speciesId) return;

    let bucket = buckets.get(speciesId);
    if (!bucket) {
      bucket = { trunk: [], canopy: [] };
      buckets.set(speciesId, bucket);
    }

    const std = mat as THREE.MeshStandardMaterial | undefined;
    const kind = classifyTreeMesh(meshName);

    if (kind === "trunk") {
      bucket.trunk.push(
        normalizeGeometry(mesh.geometry, mesh.matrixWorld, false),
      );
      if (std) {
        if (!barkMap && std.map) barkMap = std.map;
        if (!barkNormalMap && std.normalMap) barkNormalMap = std.normalMap;
        if (typeof std.roughness === "number") barkRoughness = std.roughness;
      }
    } else {
      bucket.canopy.push(
        normalizeGeometry(
          mesh.geometry,
          mesh.matrixWorld,
          true,
          canopyTierShade(meshName),
        ),
      );
      if (std) {
        if (!canopyMap && std.map) canopyMap = std.map;
        if (typeof std.roughness === "number") canopyRoughness = std.roughness;
      }
    }
  });

  const keptTextures = new Set<THREE.Texture>(
    [barkMap, barkNormalMap, canopyMap].filter(
      (t): t is THREE.Texture => t !== null,
    ),
  );
  disposeUnusedMaterials(sourceMaterials, keptTextures);

  const species: LoadedTreePack["species"] = {};
  for (const [id, bucket] of buckets) {
    if (bucket.trunk.length === 0 || bucket.canopy.length === 0) {
      bucket.trunk.forEach((g) => g.dispose());
      bucket.canopy.forEach((g) => g.dispose());
      continue;
    }

    const trunk =
      bucket.trunk.length === 1
        ? bucket.trunk[0]
        : mergeGeometries(bucket.trunk, false);
    if (bucket.trunk.length > 1) bucket.trunk.forEach((g) => g.dispose());

    const canopy =
      bucket.canopy.length === 1
        ? bucket.canopy[0]
        : mergeGeometries(bucket.canopy, false);
    if (bucket.canopy.length > 1) bucket.canopy.forEach((g) => g.dispose());

    if (!trunk || !canopy) {
      trunk?.dispose();
      canopy?.dispose();
      continue;
    }

    trunk.computeBoundingBox();
    trunk.computeBoundingSphere();
    canopy.computeBoundingBox();
    canopy.computeBoundingSphere();
    species[id] = { trunk, canopy };
  }

  if (Object.keys(species).length === 0) {
    throw new Error("Tree pack GLB contained no recognized species meshes");
  }

  const { trunkMaterial, canopyMaterial } = buildSharedTreeMaterials(
    barkMap,
    barkNormalMap,
    barkRoughness,
    canopyMap,
    canopyRoughness,
  );

  return { species, trunkMaterial, canopyMaterial };
}

function extractTreeModel(root: THREE.Object3D): LoadedTreeModel {
  root.updateMatrixWorld(true);

  const trunkParts: THREE.BufferGeometry[] = [];
  const canopyParts: THREE.BufferGeometry[] = [];
  const sourceMaterials = new Set<THREE.Material>();

  let barkMap: THREE.Texture | null = null;
  let barkNormalMap: THREE.Texture | null = null;
  let barkRoughness = 0.92;
  let canopyMap: THREE.Texture | null = null;
  let canopyMapIsPreferred = false;
  let canopyRoughness = 0.88;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;

    const mat = Array.isArray(mesh.material)
      ? mesh.material[0]
      : mesh.material;
    if (mat) sourceMaterials.add(mat);

    const std = mat as THREE.MeshStandardMaterial | undefined;
    const kind = classifyTreeMesh(mesh.name || mesh.geometry.name || "");

    if (kind === "trunk") {
      trunkParts.push(
        normalizeGeometry(mesh.geometry, mesh.matrixWorld, false),
      );
      if (std) {
        if (!barkMap && std.map) barkMap = std.map;
        if (!barkNormalMap && std.normalMap) barkNormalMap = std.normalMap;
        if (typeof std.roughness === "number") barkRoughness = std.roughness;
      }
    } else {
      const shade = canopyTierShade(mesh.name || std?.name || "");
      canopyParts.push(
        normalizeGeometry(mesh.geometry, mesh.matrixWorld, true, shade),
      );
      if (std?.map) {
        const lower = (mesh.name || std.name || "").toLowerCase();
        const isMid =
          lower.includes("mid") ||
          (!lower.includes("light") && !lower.includes("dark"));
        if (!canopyMap || (isMid && !canopyMapIsPreferred)) {
          canopyMap = std.map;
          canopyMapIsPreferred = isMid;
        }
      }
      if (std && typeof std.roughness === "number") {
        canopyRoughness = std.roughness;
      }
    }
  });

  const keptTextures = new Set<THREE.Texture>(
    [barkMap, barkNormalMap, canopyMap].filter(
      (t): t is THREE.Texture => t !== null,
    ),
  );
  disposeUnusedMaterials(sourceMaterials, keptTextures);

  if (trunkParts.length === 0 || canopyParts.length === 0) {
    trunkParts.forEach((g) => g.dispose());
    canopyParts.forEach((g) => g.dispose());
    throw new Error("Tree GLB must contain both trunk and canopy meshes");
  }

  const trunk =
    trunkParts.length === 1
      ? trunkParts[0]
      : mergeGeometries(trunkParts, false);
  if (trunkParts.length > 1) trunkParts.forEach((g) => g.dispose());

  const canopy =
    canopyParts.length === 1
      ? canopyParts[0]
      : mergeGeometries(canopyParts, false);
  if (canopyParts.length > 1) canopyParts.forEach((g) => g.dispose());

  if (!trunk || !canopy) {
    trunk?.dispose();
    canopy?.dispose();
    throw new Error("Failed to merge tree GLB geometries");
  }

  trunk.computeBoundingBox();
  trunk.computeBoundingSphere();
  canopy.computeBoundingBox();
  canopy.computeBoundingSphere();

  const { trunkMaterial, canopyMaterial } = buildSharedTreeMaterials(
    barkMap,
    barkNormalMap,
    barkRoughness,
    canopyMap,
    canopyRoughness,
  );

  return { trunk, canopy, trunkMaterial, canopyMaterial };
}

/**
 * Loads a multi-species Blender tree pack (`Acacia_A/B/C`, `Shade_A/B`
 * `*_Trunk` + `*_Canopy`) with shared bark and alpha-tested MASK canopy
 * materials ready for `TreeField` instancing.
 */
export function loadTreePackGltf(url: string): Promise<LoadedTreePack> {
  let pending = packCache.get(url);
  if (!pending) {
    const loader = new GLTFLoader();
    pending = loader.loadAsync(url).then((gltf) => extractTreePack(gltf.scene));
    pending.catch(() => {
      packCache.delete(url);
    });
    packCache.set(url, pending);
  }
  return pending;
}

/**
 * Loads and normalizes a single-species Blender tree `.glb` into a merged
 * `trunk` + `canopy` geometry/material pair.
 */
export function loadTreeGltf(url: string): Promise<LoadedTreeModel> {
  let pending = modelCache.get(url);
  if (!pending) {
    const loader = new GLTFLoader();
    pending = loader
      .loadAsync(url)
      .then((gltf) => extractTreeModel(gltf.scene));
    pending.catch(() => {
      modelCache.delete(url);
    });
    modelCache.set(url, pending);
  }
  return pending;
}
