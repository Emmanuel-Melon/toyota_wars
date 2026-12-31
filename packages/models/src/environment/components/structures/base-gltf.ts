// packages/models/src/environment/components/structures/base-gltf.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { BasePresetId } from "../../types";

export type LoadedBaseModel = {
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.MeshStandardMaterial;
};

const baseModelCache = new Map<string, Promise<LoadedBaseModel>>();

export function baseModelUrl(preset: BasePresetId): string {
  return `/models/environment/base_${preset}.glb`;
}

function normalizeBaseMeshGeometry(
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

function extractBaseModel(root: THREE.Object3D): LoadedBaseModel {
  root.updateMatrixWorld(true);

  const parts: THREE.BufferGeometry[] = [];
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

    parts.push(normalizeBaseMeshGeometry(mesh.geometry, mesh.matrixWorld));
  });

  const keptTextures = new Set<THREE.Texture>(
    [albedoMap, normalMap].filter((t): t is THREE.Texture => t !== null),
  );
  disposeUnusedMaterials(sourceMaterials, keptTextures);

  if (parts.length === 0) {
    throw new Error("Base GLB contained no meshes");
  }

  const merged =
    parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
  if (parts.length > 1) {
    for (const part of parts) part.dispose();
  }
  if (!merged) {
    throw new Error("Failed to merge base GLB geometry");
  }

  merged.computeBoundingBox();
  merged.computeBoundingSphere();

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

  return { geometry: merged, material };
}

/**
 * Loads a Blender-assembled military base preset (`base_fob.glb`, `base_hq.glb`,
 * `base_outpost.glb`, `base_checkpoint.glb`) and collapses it into a single
 * merged `BufferGeometry` + shared trim-sheet material (1 draw call per base).
 */
export function loadBaseGltf(url: string): Promise<LoadedBaseModel> {
  let pending = baseModelCache.get(url);
  if (!pending) {
    const loader = new GLTFLoader();
    pending = loader
      .loadAsync(url)
      .then((gltf) => extractBaseModel(gltf.scene));
    pending.catch(() => {
      baseModelCache.delete(url);
    });
    baseModelCache.set(url, pending);
  }
  return pending;
}
