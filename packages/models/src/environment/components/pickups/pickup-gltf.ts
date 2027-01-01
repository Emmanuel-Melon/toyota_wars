// packages/models/src/environment/components/pickups/pickup-gltf.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export type PickupCrateKind = "ammo" | "repair";

export type MergedPickupPart = {
  readonly geometry: THREE.BufferGeometry;
  readonly material: THREE.Material;
};

export type LoadedPickupPack = {
  readonly ammo: readonly MergedPickupPart[];
  readonly repair: readonly MergedPickupPart[];
};

export const DEFAULT_PICKUPS_MODEL_URL = "/models/environment/pickups.glb";

const pickupPackCache = new Map<string, Promise<LoadedPickupPack>>();

function normalizeForMerge(
  source: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
): THREE.BufferGeometry | null {
  if (!source.attributes.position || source.attributes.position.count === 0) {
    return null;
  }
  const cloned = source.clone();
  cloned.applyMatrix4(matrix);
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
    if (attr !== "position" && attr !== "normal" && attr !== "uv") {
      flat.deleteAttribute(attr);
    }
  }
  return flat;
}

/**
 * Merges all meshes under a pickup root (`Pickup_Ammo` or `Pickup_Health`)
 * bucketed by material so each crate renders in 2-3 draw calls while preserving
 * PBR camo, steel trim, brass cartridges, and crimson cross accents.
 */
function mergeCrateRoot(root: THREE.Object3D): MergedPickupPart[] {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();

  const buckets = new Map<
    string,
    { material: THREE.Material; parts: THREE.BufferGeometry[] }
  >();

  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const mat = Array.isArray(node.material) ? node.material[0] : node.material;
    if (!mat) return;
    relMatrix.multiplyMatrices(rootInv, node.matrixWorld);
    const norm = normalizeForMerge(node.geometry, relMatrix);
    if (!norm) return;
    const key = mat.name || mat.uuid;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: mat, parts: [] };
      buckets.set(key, bucket);
    }
    bucket.parts.push(norm);
  });

  const mergedParts: MergedPickupPart[] = [];
  let minY = Infinity;

  for (const [, bucket] of buckets) {
    if (bucket.parts.length === 0) continue;
    const merged =
      bucket.parts.length === 1
        ? bucket.parts[0]
        : mergeGeometries(bucket.parts, false);
    if (bucket.parts.length > 1) {
      for (const p of bucket.parts) p.dispose();
    }
    if (!merged) continue;
    merged.computeBoundingBox();
    if (merged.boundingBox && merged.boundingBox.min.y < minY) {
      minY = merged.boundingBox.min.y;
    }
    mergedParts.push({
      geometry: merged,
      material: bucket.material,
    });
  }

  // Ground each crate so local y = 0 rests flush on the desert surface
  if (Number.isFinite(minY) && Math.abs(minY) > 1e-4) {
    for (const part of mergedParts) {
      part.geometry.translate(0, -minY, 0);
      part.geometry.computeBoundingBox();
      part.geometry.computeBoundingSphere();
    }
  } else {
    for (const part of mergedParts) {
      part.geometry.computeBoundingSphere();
    }
  }

  return mergedParts;
}

function extractPickupPack(scene: THREE.Group): LoadedPickupPack {
  scene.updateMatrixWorld(true);
  const ammoRoot = scene.getObjectByName("Pickup_Ammo");
  const healthRoot = scene.getObjectByName("Pickup_Health");

  const ammo = ammoRoot ? mergeCrateRoot(ammoRoot) : [];
  const repair = healthRoot ? mergeCrateRoot(healthRoot) : [];

  if (ammo.length === 0 && repair.length === 0) {
    throw new Error(
      "Pickup GLB did not contain expected Pickup_Ammo / Pickup_Health nodes",
    );
  }

  return { ammo, repair };
}

/**
 * Loads the Blender-generated health & ammo pickup crates (`pickups.glb`) once
 * per URL and returns shared merged parts ready for pooled instantiation.
 */
export function loadPickupPackGltf(
  url: string = DEFAULT_PICKUPS_MODEL_URL,
): Promise<LoadedPickupPack> {
  let pending = pickupPackCache.get(url);
  if (!pending) {
    const loader = new GLTFLoader();
    pending = loader
      .loadAsync(url)
      .then((gltf) => extractPickupPack(gltf.scene));
    pending.catch(() => {
      pickupPackCache.delete(url);
    });
    pickupPackCache.set(url, pending);
  }
  return pending;
}

/** Preloads `pickups.glb` in the background so first enemy drop never hitches. */
export function preloadPickupPackGltf(
  url: string = DEFAULT_PICKUPS_MODEL_URL,
): void {
  if (typeof window === "undefined") return;
  void loadPickupPackGltf(url).catch(() => {});
}
