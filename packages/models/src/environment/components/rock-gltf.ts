// packages/models/src/environment/components/rock-gltf.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type LoadedRockPack = {
  readonly variants: readonly THREE.BufferGeometry[];
  readonly material: THREE.MeshStandardMaterial;
};

const rockPackCache = new Map<string, Promise<LoadedRockPack>>();

function normalizeRockGeometry(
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

  // Ensure a 3-component RGB color attribute (preserving baked COLOR_0 AO).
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

function extractRockPack(root: THREE.Object3D): LoadedRockPack {
  root.updateMatrixWorld(true);

  const entries: { name: string; geometry: THREE.BufferGeometry }[] = [];
  const sourceMaterials = new Set<THREE.Material>();

  let albedoMap: THREE.Texture | null = null;
  let normalMap: THREE.Texture | null = null;
  let roughness = 0.92;
  let metalness = 0.02;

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

    const name = mesh.name || mesh.geometry.name || `Rock_${entries.length + 1}`;
    entries.push({
      name,
      geometry: normalizeRockGeometry(mesh.geometry, mesh.matrixWorld),
    });
  });

  const keptTextures = new Set<THREE.Texture>(
    [albedoMap, normalMap].filter((t): t is THREE.Texture => t !== null),
  );
  disposeUnusedMaterials(sourceMaterials, keptTextures);

  if (entries.length === 0) {
    throw new Error("Rock pack GLB contained no mesh variants");
  }

  entries.sort((a, b) => a.name.localeCompare(b.name));

  const material = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    map: albedoMap,
    normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    vertexColors: true,
    roughness,
    metalness,
    side: THREE.FrontSide,
  });

  return {
    variants: entries.map((e) => e.geometry),
    material,
  };
}

/**
 * Loads the multi-variant Blender desert rock pack (`Rock_01`..`Rock_06`)
 * sharing a single sandstone PBR material and baked `COLOR_0` AO ready for
 * `ArenaObstacles`'s 240 m spatial cell baker.
 */
export function loadRockPackGltf(url: string): Promise<LoadedRockPack> {
  let pending = rockPackCache.get(url);
  if (!pending) {
    const loader = new GLTFLoader();
    pending = loader
      .loadAsync(url)
      .then((gltf) => extractRockPack(gltf.scene));
    pending.catch(() => {
      rockPackCache.delete(url);
    });
    rockPackCache.set(url, pending);
  }
  return pending;
}
