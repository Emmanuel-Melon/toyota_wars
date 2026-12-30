// packages/models/src/environment/components/trees/tree-gltf.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type LoadedTreeModel = {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
  trunkMaterial: THREE.MeshStandardMaterial;
  canopyMaterial: THREE.MeshStandardMaterial;
};

const modelCache = new Map<string, Promise<LoadedTreeModel>>();

function addVertexColor(
  geometry: THREE.BufferGeometry,
  shade: number,
): void {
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
  vertexColorShade?: number,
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
    flat.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }

  // Strip extra attributes (e.g. tangent, uv1) so mergeGeometries succeeds cleanly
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

  if (vertexColorShade !== undefined) {
    if (!flat.attributes.color) {
      addVertexColor(flat, vertexColorShade);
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
      trunkParts.push(normalizeGeometry(mesh.geometry, mesh.matrixWorld));
      if (std) {
        if (!barkMap && std.map) barkMap = std.map;
        if (!barkNormalMap && std.normalMap) barkNormalMap = std.normalMap;
        if (typeof std.roughness === "number") barkRoughness = std.roughness;
      }
    } else {
      const shade = canopyTierShade(mesh.name || std?.name || "");
      canopyParts.push(
        normalizeGeometry(mesh.geometry, mesh.matrixWorld, shade),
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

  // Dispose unused source materials and redundant foliage textures
  const keptTextures = new Set<THREE.Texture>(
    [barkMap, barkNormalMap, canopyMap].filter(
      (t): t is THREE.Texture => t !== null,
    ),
  );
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

  return { trunk, canopy, trunkMaterial, canopyMaterial };
}

/**
 * Loads and normalizes a Blender tree `.glb` into a single merged `trunk` +
 * `canopy` geometry/material pair ready for `TreeField` instancing.
 */
export function loadTreeGltf(url: string): Promise<LoadedTreeModel> {
  let pending = modelCache.get(url);
  if (!pending) {
    const loader = new GLTFLoader();
    pending = loader.loadAsync(url).then((gltf) => extractTreeModel(gltf.scene));
    pending.catch(() => {
      modelCache.delete(url);
    });
    modelCache.set(url, pending);
  }
  return pending;
}
