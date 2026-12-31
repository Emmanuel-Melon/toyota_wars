// packages/models/src/environment/components/structures/structure-gltf.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type StructureNodeKey =
  | "Building_Small"
  | "Building_Barracks"
  | "Building_Command"
  | "Watchtower"
  | "Checkpoint"
  | "Wall_Segment"
  | "Sandbag_Wall"
  | "Signpost_Crossroads"
  | "Motor_Pool"
  | "Fuel_Depot"
  | "Mortar_Pit";

export type LoadedStructurePack = {
  readonly meshes: Partial<Record<StructureNodeKey, THREE.BufferGeometry>>;
  readonly material: THREE.MeshStandardMaterial;
};

export const DEFAULT_STRUCTURES_MODEL_URL =
  "/models/environment/structures.glb";

const STRUCTURE_NODE_KEYS: readonly StructureNodeKey[] = [
  "Building_Small",
  "Building_Barracks",
  "Building_Command",
  "Watchtower",
  "Checkpoint",
  "Wall_Segment",
  "Sandbag_Wall",
  "Signpost_Crossroads",
  "Motor_Pool",
  "Fuel_Depot",
  "Mortar_Pit",
];

const structurePackCache = new Map<string, Promise<LoadedStructurePack>>();

function resolveStructureNodeKey(name: string): StructureNodeKey | null {
  const lower = name.toLowerCase();
  for (const key of STRUCTURE_NODE_KEYS) {
    const keyLower = key.toLowerCase();
    if (lower === keyLower || lower.startsWith(`${keyLower}_`)) {
      return key;
    }
  }
  return null;
}

/**
 * Normalizes every structure geometry to the exact same non-indexed attribute
 * layout (`position`, `normal`, `uv`, RGB `color`) so `<StaticBatch>` merges
 * every building, watchtower, wall, sandbag, and checkpoint inside a 240 m
 * cell into a single draw call.
 */
function normalizeStructureGeometry(
  source: THREE.BufferGeometry,
  worldMatrix: THREE.Matrix4,
): THREE.BufferGeometry {
  const cloned = source.clone();
  cloned.applyMatrix4(worldMatrix);
  const flat = cloned.index ? cloned.toNonIndexed() : cloned;
  if (flat !== cloned) cloned.dispose();

  if (!flat.attributes.normal) {
    flat.computeVertexNormals();
  }

  const count = flat.attributes.position.count;
  if (!flat.attributes.uv) {
    flat.setAttribute(
      "uv",
      new THREE.BufferAttribute(new Float32Array(count * 2), 2),
    );
  }

  const srcColor = flat.attributes.color;
  const colors = new Float32Array(count * 3);
  if (srcColor) {
    for (let i = 0; i < count; i += 1) {
      colors[i * 3] = srcColor.getX(i);
      colors[i * 3 + 1] = srcColor.getY(i);
      colors[i * 3 + 2] = srcColor.getZ(i);
    }
  } else {
    colors.fill(1);
  }
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));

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

  flat.computeBoundingBox();
  flat.computeBoundingSphere();
  return flat;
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

function extractStructurePack(root: THREE.Object3D): LoadedStructurePack {
  root.updateMatrixWorld(true);

  const meshes: Partial<Record<StructureNodeKey, THREE.BufferGeometry>> = {};
  const sourceMaterials = new Set<THREE.Material>();

  let albedoMap: THREE.Texture | null = null;
  let normalMap: THREE.Texture | null = null;
  let roughness = 0.9;
  let metalness = 0.04;

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes?.position) return;

    const mat = Array.isArray(mesh.material)
      ? mesh.material[0]
      : mesh.material;
    if (mat) {
      sourceMaterials.add(mat);
      const std = mat as THREE.MeshStandardMaterial;
      if (!albedoMap && std.map) albedoMap = std.map;
      if (!normalMap && std.normalMap) normalMap = std.normalMap;
      if (typeof std.roughness === "number") roughness = std.roughness;
      if (typeof std.metalness === "number") metalness = std.metalness;
    }

    const key = resolveStructureNodeKey(mesh.name || mesh.geometry.name || "");
    if (!key || meshes[key]) return;
    meshes[key] = normalizeStructureGeometry(mesh.geometry, mesh.matrixWorld);
  });

  const keptTextures = new Set<THREE.Texture>(
    [albedoMap, normalMap].filter((t): t is THREE.Texture => t !== null),
  );
  disposeUnusedMaterials(sourceMaterials, keptTextures);

  if (Object.keys(meshes).length === 0) {
    throw new Error("Structure pack GLB contained no recognized structure nodes");
  }

  const material = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: albedoMap,
    normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    vertexColors: true,
    roughness,
    metalness,
    side: THREE.FrontSide,
  });

  return { meshes, material };
}

/**
 * Loads the modular Blender desert outpost & checkpoint pack (`structures.glb`)
 * sharing one 1024^2 trim-sheet material ready for `<StaticBatch>` merging and
 * `LocationSites` signpost instancing.
 */
export function loadStructurePackGltf(
  url: string = DEFAULT_STRUCTURES_MODEL_URL,
): Promise<LoadedStructurePack> {
  let pending = structurePackCache.get(url);
  if (!pending) {
    const loader = new GLTFLoader();
    pending = loader
      .loadAsync(url)
      .then((gltf) => extractStructurePack(gltf.scene));
    pending.catch(() => {
      structurePackCache.delete(url);
    });
    structurePackCache.set(url, pending);
  }
  return pending;
}
