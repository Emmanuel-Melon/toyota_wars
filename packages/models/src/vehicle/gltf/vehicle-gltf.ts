// packages/models/src/vehicle/gltf/vehicle-gltf.ts
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { VehiclePalette } from "../types";

export type VehicleWheelCorner = "FL" | "FR" | "RL" | "RR";

export type MergedMeshPart = {
  readonly materialKey: string;
  readonly baseMaterial: THREE.Material;
  readonly geometry: THREE.BufferGeometry;
  readonly castShadow: boolean;
};

export type WheelMountDef = {
  readonly key: VehicleWheelCorner;
  readonly steers: boolean;
  readonly side: "L" | "R";
  readonly position: readonly [number, number, number];
};

export type MergedWeaponRig = {
  readonly pedestal: readonly MergedMeshPart[];
  readonly turretYawPosition: readonly [number, number, number];
  readonly turretYaw: readonly MergedMeshPart[];
  readonly turretPitchPosition: readonly [number, number, number];
  readonly turretPitch: readonly MergedMeshPart[];
  readonly barrelSlidePosition: readonly [number, number, number];
  readonly barrelSlide: readonly MergedMeshPart[];
  readonly muzzles: readonly (readonly [number, number, number])[];
};

export type MergedVehicleChassis = {
  readonly hullParts: readonly MergedMeshPart[];
  readonly crewParts: readonly MergedMeshPart[];
  readonly leftWheelParts: readonly MergedMeshPart[];
  readonly rightWheelParts: readonly MergedMeshPart[];
  readonly wheelMounts: readonly WheelMountDef[];
  readonly mountSocketPosition: readonly [number, number, number];
  readonly embeddedWeapon: MergedWeaponRig | null;
  readonly wheelRadius: number;
};

export type InstantiatedWheelRig = {
  readonly key: VehicleWheelCorner;
  readonly steers: boolean;
  readonly steerGroup: THREE.Group;
  readonly spinGroup: THREE.Group;
};

export type WreckVisualOptions = {
  /** Charred tone index (0 = soot-black, 1 = charcoal, 2 = scorched-rust). */
  readonly tone?: number;
  /** Keep the bed weapon visible on the wreck (e.g. crooked or blown off beside bed). */
  readonly keepWeapon?: boolean;
};

export type InstantiatedVehicleRig = {
  readonly bodyGroup: THREE.Group;
  readonly crewGroup: THREE.Group;
  readonly wheelsRoot: THREE.Group;
  readonly wheels: readonly InstantiatedWheelRig[];
  readonly weaponRoot: THREE.Group | null;
  readonly mountSocketPosition: readonly [number, number, number];
  readonly turretYaw: THREE.Group | null;
  readonly turretPitch: THREE.Group | null;
  readonly barrelSlide: THREE.Group | null;
  readonly muzzleAnchor: THREE.Object3D | null;
  readonly muzzles: readonly (readonly [number, number, number])[];
  readonly applyPalette: (
    palette: VehiclePalette,
    wrecked: boolean,
    wreckOptions?: WreckVisualOptions,
  ) => void;
};

const WHEEL_CORNERS: readonly {
  key: VehicleWheelCorner;
  steers: boolean;
  side: "L" | "R";
}[] = [
  { key: "FL", steers: true, side: "L" },
  { key: "FR", steers: true, side: "R" },
  { key: "RL", steers: false, side: "L" },
  { key: "RR", steers: false, side: "R" },
];

const CHARRED_HULL_MATERIALS = [
  new THREE.MeshStandardMaterial({
    name: "GLB_Charred_Soot",
    color: "#221e1b",
    roughness: 0.96,
    metalness: 0.08,
  }),
  new THREE.MeshStandardMaterial({
    name: "GLB_Charred_Ash",
    color: "#3a332d",
    roughness: 0.94,
    metalness: 0.1,
  }),
  new THREE.MeshStandardMaterial({
    name: "GLB_Charred_Scorched",
    color: "#4a3325",
    roughness: 0.92,
    metalness: 0.14,
  }),
] as const;

const CHARRED_GLASS_MATERIAL = new THREE.MeshStandardMaterial({
  name: "GLB_Charred_Glass",
  color: "#151311",
  roughness: 0.84,
  metalness: 0.15,
});

const gltfSceneCache = new Map<string, Promise<THREE.Group>>();
const chassisCache = new Map<string, Promise<MergedVehicleChassis>>();
const weaponCache = new Map<string, Promise<MergedWeaponRig>>();
const grayscaleTextureCache = new WeakMap<THREE.Texture, THREE.Texture>();
const factionMaterialCache = new Map<string, THREE.Material>();

function loadRawGltfScene(url: string): Promise<THREE.Group> {
  let pending = gltfSceneCache.get(url);
  if (!pending) {
    pending = new Promise<THREE.Group>((resolve, reject) => {
      const loader = new GLTFLoader();
      loader.load(
        url,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => {
          gltfSceneCache.delete(url);
          reject(err);
        },
      );
    });
    gltfSceneCache.set(url, pending);
  }
  return pending;
}

function isNoShadowMaterial(material: THREE.Material, meshName: string): boolean {
  const m = material.name.toLowerCase();
  const n = meshName.toLowerCase();
  return (
    m.includes("visor") ||
    m.includes("emissive") ||
    n.includes("windshield") ||
    n.includes("glass") ||
    n.includes("mirrorface")
  );
}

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
 * Merges all meshes under `root` (skipping `excluded` subtrees) into one shared
 * BufferGeometry per material so 250+ sub-meshes collapse into ~6–8 draw calls.
 */
function mergeSubtreeByMaterial(
  root: THREE.Object3D,
  excluded: ReadonlySet<THREE.Object3D>,
): MergedMeshPart[] {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();

  const buckets = new Map<
    string,
    {
      material: THREE.Material;
      castShadow: boolean;
      parts: THREE.BufferGeometry[];
    }
  >();

  const visit = (node: THREE.Object3D) => {
    if (excluded.has(node)) return;

    if (node instanceof THREE.Mesh) {
      const mat = Array.isArray(node.material)
        ? node.material[0]
        : node.material;
      if (mat) {
        relMatrix.multiplyMatrices(rootInv, node.matrixWorld);
        const norm = normalizeForMerge(node.geometry, relMatrix);
        if (norm) {
          const castShadow = !isNoShadowMaterial(mat, node.name);
          const key = `${mat.name || mat.uuid}|${castShadow ? "1" : "0"}`;
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = { material: mat, castShadow, parts: [] };
            buckets.set(key, bucket);
          }
          bucket.parts.push(norm);
        }
      }
    }

    for (let i = 0; i < node.children.length; i += 1) {
      visit(node.children[i]);
    }
  };

  visit(root);

  const mergedParts: MergedMeshPart[] = [];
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
    merged.computeBoundingSphere();
    mergedParts.push({
      materialKey: bucket.material.name || bucket.material.uuid,
      baseMaterial: bucket.material,
      geometry: merged,
      castShadow: bucket.castShadow,
    });
  }

  return mergedParts;
}

/**
 * Merges a set of subtrees (e.g. `LC_Driver_Root` + `LC_Passenger_Root`) into
 * `coordRoot`'s local space, bucketed by material so the entire cab crew shares
 * one merged mesh per material and can be hidden cleanly on wrecks.
 */
function mergeSubtreesByMaterial(
  coordRoot: THREE.Object3D,
  subtrees: readonly THREE.Object3D[],
): MergedMeshPart[] {
  if (subtrees.length === 0) return [];
  coordRoot.updateMatrixWorld(true);
  const rootInv = coordRoot.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();

  const buckets = new Map<
    string,
    {
      material: THREE.Material;
      castShadow: boolean;
      parts: THREE.BufferGeometry[];
    }
  >();

  for (let s = 0; s < subtrees.length; s += 1) {
    subtrees[s].traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const mat = Array.isArray(node.material)
        ? node.material[0]
        : node.material;
      if (!mat) return;
      relMatrix.multiplyMatrices(rootInv, node.matrixWorld);
      const norm = normalizeForMerge(node.geometry, relMatrix);
      if (!norm) return;
      const castShadow = !isNoShadowMaterial(mat, node.name);
      const key = `${mat.name || mat.uuid}|${castShadow ? "1" : "0"}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { material: mat, castShadow, parts: [] };
        buckets.set(key, bucket);
      }
      bucket.parts.push(norm);
    });
  }

  const mergedParts: MergedMeshPart[] = [];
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
    merged.computeBoundingSphere();
    mergedParts.push({
      materialKey: bucket.material.name || bucket.material.uuid,
      baseMaterial: bucket.material,
      geometry: merged,
      castShadow: bucket.castShadow,
    });
  }

  return mergedParts;
}

function mergeWheelPair(
  pieces: readonly (THREE.Object3D | undefined)[],
  center: THREE.Vector3,
): MergedMeshPart[] {
  const buckets = new Map<
    string,
    { material: THREE.Material; parts: THREE.BufferGeometry[] }
  >();
  const offsetMatrix = new THREE.Matrix4().makeTranslation(
    -center.x,
    -center.y,
    -center.z,
  );
  const relMatrix = new THREE.Matrix4();

  for (const piece of pieces) {
    if (!piece) continue;
    piece.updateMatrixWorld(true);
    piece.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (!mat) return;
      relMatrix.multiplyMatrices(offsetMatrix, obj.matrixWorld);
      const norm = normalizeForMerge(obj.geometry, relMatrix);
      if (!norm) return;
      const key = mat.name || mat.uuid;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { material: mat, parts: [] };
        buckets.set(key, bucket);
      }
      bucket.parts.push(norm);
    });
  }

  const out: MergedMeshPart[] = [];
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
    merged.computeBoundingSphere();
    out.push({
      materialKey: bucket.material.name || bucket.material.uuid,
      baseMaterial: bucket.material,
      geometry: merged,
      castShadow: true,
    });
  }
  return out;
}

function extractWeaponRig(weaponRoot: THREE.Object3D): MergedWeaponRig {
  weaponRoot.updateMatrixWorld(true);

  const turretYaw = weaponRoot.getObjectByName("Turret_Yaw") ?? null;
  const turretPitch = weaponRoot.getObjectByName("Turret_Pitch") ?? null;
  const barrelSlide = weaponRoot.getObjectByName("Barrel_Slide") ?? null;

  const pedestalExcluded = new Set<THREE.Object3D>();
  if (turretYaw) pedestalExcluded.add(turretYaw);

  const yawExcluded = new Set<THREE.Object3D>();
  if (turretPitch) yawExcluded.add(turretPitch);

  const pitchExcluded = new Set<THREE.Object3D>();
  if (barrelSlide) pitchExcluded.add(barrelSlide);

  const pedestal = mergeSubtreeByMaterial(weaponRoot, pedestalExcluded);
  const turretYawParts = turretYaw
    ? mergeSubtreeByMaterial(turretYaw, yawExcluded)
    : [];
  const turretPitchParts = turretPitch
    ? mergeSubtreeByMaterial(turretPitch, pitchExcluded)
    : [];
  const barrelSlideParts = barrelSlide
    ? mergeSubtreeByMaterial(barrelSlide, new Set())
    : [];

  // Collect Muzzle_0, Muzzle_1, ... in barrelSlide local coordinates
  const muzzleNodes: THREE.Object3D[] = [];
  const muzzleSearchRoot = barrelSlide ?? turretPitch ?? weaponRoot;
  muzzleSearchRoot.traverse((obj) => {
    if (/^Muzzle_\d+$/i.test(obj.name)) {
      muzzleNodes.push(obj);
    }
  });
  muzzleNodes.sort((a, b) => a.name.localeCompare(b.name));

  const muzzles: [number, number, number][] = muzzleNodes.map((m) => [
    m.position.x,
    m.position.y,
    m.position.z,
  ]);

  return {
    pedestal,
    turretYawPosition: turretYaw
      ? [turretYaw.position.x, turretYaw.position.y, turretYaw.position.z]
      : [0, 0, 0],
    turretYaw: turretYawParts,
    turretPitchPosition: turretPitch
      ? [turretPitch.position.x, turretPitch.position.y, turretPitch.position.z]
      : [0, 0, 0],
    turretPitch: turretPitchParts,
    barrelSlidePosition: barrelSlide
      ? [barrelSlide.position.x, barrelSlide.position.y, barrelSlide.position.z]
      : [0, 0, 0],
    barrelSlide: barrelSlideParts,
    muzzles: muzzles.length > 0 ? muzzles : [[0, 0.02, 1.85]],
  };
}

function extractVehicleChassis(scene: THREE.Group): MergedVehicleChassis {
  scene.updateMatrixWorld(true);
  const root = scene.getObjectByName("LandCruiser_Root") ?? scene;
  root.updateMatrixWorld(true);

  const excluded = new Set<THREE.Object3D>();
  const wheelMounts: WheelMountDef[] = [];
  let leftWheelParts: MergedMeshPart[] = [];
  let rightWheelParts: MergedMeshPart[] = [];
  let wheelRadius = 0.395;

  for (const corner of WHEEL_CORNERS) {
    const rim = root.getObjectByName(`LC_Wheel_Rim_${corner.key}`);
    const tire = root.getObjectByName(`LC_Wheel_Tire_${corner.key}`);
    if (rim) excluded.add(rim);
    if (tire) excluded.add(tire);

    const primary = tire ?? rim;
    if (!primary) continue;

    wheelMounts.push({
      key: corner.key,
      steers: corner.steers,
      side: corner.side,
      position: [primary.position.x, primary.position.y, primary.position.z],
    });

    if (corner.side === "L" && leftWheelParts.length === 0) {
      const worldCenter = new THREE.Vector3();
      primary.getWorldPosition(worldCenter);
      leftWheelParts = mergeWheelPair([rim, tire], worldCenter);
      if (primary.position.y > 0.1) wheelRadius = primary.position.y;
    } else if (corner.side === "R" && rightWheelParts.length === 0) {
      const worldCenter = new THREE.Vector3();
      primary.getWorldPosition(worldCenter);
      rightWheelParts = mergeWheelPair([rim, tire], worldCenter);
    }
  }

  if (rightWheelParts.length === 0) rightWheelParts = leftWheelParts;
  if (leftWheelParts.length === 0) leftWheelParts = rightWheelParts;

  const mountSocket = root.getObjectByName("Mount_Socket");
  const weaponRoot =
    mountSocket?.getObjectByName("WeaponRoot") ??
    root.getObjectByName("WeaponRoot") ??
    null;
  if (weaponRoot) excluded.add(weaponRoot);

  // Extract cab crew roots (`LC_Driver_Root`, `LC_Passenger_Root`) into a
  // separate merged bucket so they hide cleanly when the vehicle is wrecked
  // while still sharing cached faction uniform/vest materials.
  const crewRoots: THREE.Object3D[] = [];
  for (const child of root.children) {
    if (
      child !== weaponRoot &&
      /^(?:LC_)?(?:Driver|Passenger)_Root$/i.test(child.name)
    ) {
      crewRoots.push(child);
      excluded.add(child);
    }
  }

  const mountSocketPosition: [number, number, number] = mountSocket
    ? [mountSocket.position.x, mountSocket.position.y, mountSocket.position.z]
    : [0, 0.793, -1.47];

  const hullParts = mergeSubtreeByMaterial(root, excluded);
  const crewParts = mergeSubtreesByMaterial(root, crewRoots);
  const embeddedWeapon = weaponRoot ? extractWeaponRig(weaponRoot) : null;

  return {
    hullParts,
    crewParts,
    leftWheelParts,
    rightWheelParts,
    wheelMounts,
    mountSocketPosition,
    embeddedWeapon,
    wheelRadius,
  };
}

/**
 * Converts a colored camo texture into a bright neutral luminance texture ONCE
 * so multiplying any faction palette color (warm sand, olive, cool slate steel)
 * preserves the camo breakup cleanly without muddy hue bleed.
 */
function toNeutralCamoTexture(source: THREE.Texture): THREE.Texture {
  const cached = grayscaleTextureCache.get(source);
  if (cached) return cached;

  const image = source.image as
    | HTMLImageElement
    | HTMLCanvasElement
    | ImageBitmap
    | undefined;
  if (!image || typeof document === "undefined") {
    return source;
  }

  const width = "width" in image ? image.width : 0;
  const height = "height" in image ? image.height : 0;
  if (!width || !height) return source;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return source;

  ctx.drawImage(image as CanvasImageSource, 0, 0, width, height);
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;

  // Compute mean luminance so we normalize around ~0.82 (preserves rich contrast)
  let sum = 0;
  const pixelCount = width * height;
  for (let i = 0; i < data.length; i += 4) {
    sum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  }
  const mean = Math.max(32, sum / Math.max(1, pixelCount));
  const gain = 212 / mean;

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const v = Math.min(255, Math.max(48, Math.round(lum * gain)));
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
  }
  ctx.putImageData(imgData, 0, 0);

  const neutral = new THREE.CanvasTexture(canvas);
  neutral.wrapS = source.wrapS;
  neutral.wrapT = source.wrapT;
  neutral.repeat.copy(source.repeat);
  neutral.offset.copy(source.offset);
  neutral.flipY = source.flipY;
  neutral.colorSpace = THREE.SRGBColorSpace;
  neutral.anisotropy = Math.max(4, source.anisotropy || 1);
  neutral.needsUpdate = true;

  grayscaleTextureCache.set(source, neutral);
  return neutral;
}

/**
 * Resolves a cached, shared faction material for a semantic Blender slot
 * (`LC_Mat_fabric_primary`, `LC_Mat_fabric_secondary`, `LC_Mat_accent`).
 * Non-painted hardware/metal/rubber/glass materials are shared directly.
 */
function resolveFactionMaterial(
  part: MergedMeshPart,
  palette: VehiclePalette,
  wrecked: boolean,
  wreckTone = 0,
): THREE.Material {
  const name = part.materialKey.toLowerCase();

  if (wrecked) {
    if (name.includes("visor")) return CHARRED_GLASS_MATERIAL;
    const idx =
      ((wreckTone % CHARRED_HULL_MATERIALS.length) +
        CHARRED_HULL_MATERIALS.length) %
      CHARRED_HULL_MATERIALS.length;
    return CHARRED_HULL_MATERIALS[idx];
  }

  let role: "body" | "cabin" | "accent" | null = null;
  if (name.includes("fabric_primary") || name.includes("bodypaint")) {
    role = "body";
  } else if (name.includes("fabric_secondary")) {
    role = "cabin";
  } else if (name.includes("accent")) {
    role = "accent";
  }

  if (!role || !(part.baseMaterial instanceof THREE.MeshStandardMaterial)) {
    return part.baseMaterial;
  }

  const targetHex =
    role === "body"
      ? palette.body
      : role === "cabin"
        ? palette.cabin
        : palette.accent;

  const cacheKey = `${part.baseMaterial.uuid}:${role}:${targetHex}`;
  const cached = factionMaterialCache.get(cacheKey);
  if (cached) return cached;

  const mat = part.baseMaterial.clone();
  mat.name = `${part.baseMaterial.name}_${role}_${targetHex}`;
  if (mat.map) {
    mat.map = toNeutralCamoTexture(mat.map);
  }
  mat.color.set(targetHex);
  mat.needsUpdate = true;

  factionMaterialCache.set(cacheKey, mat);
  return mat;
}

/** Loads and merges a Blender vehicle chassis GLB once per URL. */
export function loadMergedVehicleChassis(
  url: string,
): Promise<MergedVehicleChassis> {
  let pending = chassisCache.get(url);
  if (!pending) {
    pending = loadRawGltfScene(url)
      .then((scene) => extractVehicleChassis(scene))
      .catch((err) => {
        chassisCache.delete(url);
        throw err;
      });
    chassisCache.set(url, pending);
  }
  return pending;
}

/** Loads and merges a standalone modular Blender weapon GLB once per URL. */
export function loadMergedWeaponRig(url: string): Promise<MergedWeaponRig> {
  let pending = weaponCache.get(url);
  if (!pending) {
    pending = loadRawGltfScene(url)
      .then((scene) => {
        const weaponRoot = scene.getObjectByName("WeaponRoot") ?? scene;
        return extractWeaponRig(weaponRoot);
      })
      .catch((err) => {
        weaponCache.delete(url);
        throw err;
      });
    weaponCache.set(url, pending);
  }
  return pending;
}

/** Preloads a chassis or weapon GLB in the background so spawns never hitch. */
export function preloadMergedVehicleAssets(
  chassisUrls: readonly string[],
  weaponUrls: readonly string[] = [],
): void {
  if (typeof window === "undefined") return;
  for (const url of chassisUrls) {
    void loadMergedVehicleChassis(url).catch(() => {});
  }
  for (const url of weaponUrls) {
    void loadMergedWeaponRig(url).catch(() => {});
  }
}

/**
 * Instantiates a lightweight vehicle hierarchy sharing all merged
 * BufferGeometries and cached faction materials (zero per-unit geometry clones).
 */
export function instantiateMergedVehicle(
  chassis: MergedVehicleChassis,
  weapon: MergedWeaponRig | null,
  palette: VehiclePalette,
  wrecked = false,
): InstantiatedVehicleRig {
  const materialBindings: Array<{ mesh: THREE.Mesh; part: MergedMeshPart }> =
    [];

  const addMergedParts = (
    parent: THREE.Object3D,
    parts: readonly MergedMeshPart[],
  ) => {
    for (let i = 0; i < parts.length; i += 1) {
      const part = parts[i];
      const mesh = new THREE.Mesh(
        part.geometry,
        resolveFactionMaterial(part, palette, wrecked),
      );
      mesh.castShadow = part.castShadow;
      mesh.receiveShadow = true;
      parent.add(mesh);
      materialBindings.push({ mesh, part });
    }
  };

  // 1. Static merged hull + wreck-hidden merged cab crew
  const bodyGroup = new THREE.Group();
  bodyGroup.name = "GLB_Hull_Merged";
  addMergedParts(bodyGroup, chassis.hullParts);

  const crewGroup = new THREE.Group();
  crewGroup.name = "GLB_CabCrew_Merged";
  crewGroup.visible = !wrecked;
  addMergedParts(crewGroup, chassis.crewParts);
  bodyGroup.add(crewGroup);

  // 2. Unsprung wheels sharing 2 merged wheel geometry sets across all 4 corners
  const wheelsRoot = new THREE.Group();
  wheelsRoot.name = "GLB_Wheels_Unsprung";
  const wheels: InstantiatedWheelRig[] = [];

  for (const mount of chassis.wheelMounts) {
    const steerGroup = new THREE.Group();
    steerGroup.name = `GLB_WheelSteer_${mount.key}`;
    steerGroup.position.set(
      mount.position[0],
      mount.position[1],
      mount.position[2],
    );

    const spinGroup = new THREE.Group();
    spinGroup.name = `GLB_WheelSpin_${mount.key}`;
    steerGroup.add(spinGroup);

    const wheelParts =
      mount.side === "L" ? chassis.leftWheelParts : chassis.rightWheelParts;
    addMergedParts(spinGroup, wheelParts);

    wheelsRoot.add(steerGroup);
    wheels.push({
      key: mount.key,
      steers: mount.steers,
      steerGroup,
      spinGroup,
    });
  }

  // 3. Modular weapon mounted at Mount_Socket
  const activeWeapon = weapon ?? chassis.embeddedWeapon;
  let weaponRoot: THREE.Group | null = null;
  let turretYaw: THREE.Group | null = null;
  let turretPitch: THREE.Group | null = null;
  let barrelSlide: THREE.Group | null = null;
  let muzzleAnchor: THREE.Object3D | null = null;
  let muzzles: readonly (readonly [number, number, number])[] = [];

  if (activeWeapon) {
    weaponRoot = new THREE.Group();
    weaponRoot.name = "GLB_Weapon_Root";
    weaponRoot.position.set(
      chassis.mountSocketPosition[0],
      chassis.mountSocketPosition[1],
      chassis.mountSocketPosition[2],
    );
    weaponRoot.visible = !wrecked;
    addMergedParts(weaponRoot, activeWeapon.pedestal);

    turretYaw = new THREE.Group();
    turretYaw.name = "GLB_Turret_Yaw";
    turretYaw.position.set(
      activeWeapon.turretYawPosition[0],
      activeWeapon.turretYawPosition[1],
      activeWeapon.turretYawPosition[2],
    );
    addMergedParts(turretYaw, activeWeapon.turretYaw);
    weaponRoot.add(turretYaw);

    turretPitch = new THREE.Group();
    turretPitch.name = "GLB_Turret_Pitch";
    turretPitch.position.set(
      activeWeapon.turretPitchPosition[0],
      activeWeapon.turretPitchPosition[1],
      activeWeapon.turretPitchPosition[2],
    );
    addMergedParts(turretPitch, activeWeapon.turretPitch);
    turretYaw.add(turretPitch);

    barrelSlide = new THREE.Group();
    barrelSlide.name = "GLB_Barrel_Slide";
    barrelSlide.position.set(
      activeWeapon.barrelSlidePosition[0],
      activeWeapon.barrelSlidePosition[1],
      activeWeapon.barrelSlidePosition[2],
    );
    addMergedParts(barrelSlide, activeWeapon.barrelSlide);
    turretPitch.add(barrelSlide);

    muzzles = activeWeapon.muzzles;
    let avgX = 0;
    let avgY = 0;
    let avgZ = 0;
    for (let i = 0; i < muzzles.length; i += 1) {
      avgX += muzzles[i][0];
      avgY += muzzles[i][1];
      avgZ += muzzles[i][2];
    }
    const count = Math.max(1, muzzles.length);
    muzzleAnchor = new THREE.Object3D();
    muzzleAnchor.name = "GLB_Muzzle_Anchor";
    muzzleAnchor.position.set(avgX / count, avgY / count, avgZ / count);
    barrelSlide.add(muzzleAnchor);

    bodyGroup.add(weaponRoot);
  }

  const applyPalette = (
    nextPalette: VehiclePalette,
    nextWrecked: boolean,
    wreckOptions?: WreckVisualOptions,
  ) => {
    const keepWeapon = wreckOptions?.keepWeapon === true;
    const tone = wreckOptions?.tone ?? 0;
    crewGroup.visible = !nextWrecked;
    if (weaponRoot) weaponRoot.visible = !nextWrecked || keepWeapon;
    for (let i = 0; i < materialBindings.length; i += 1) {
      const binding = materialBindings[i];
      binding.mesh.material = resolveFactionMaterial(
        binding.part,
        nextPalette,
        nextWrecked,
        tone,
      );
    }
  };

  return {
    bodyGroup,
    crewGroup,
    wheelsRoot,
    wheels,
    weaponRoot,
    mountSocketPosition: chassis.mountSocketPosition,
    turretYaw,
    turretPitch,
    barrelSlide,
    muzzleAnchor,
    muzzles,
    applyPalette,
  };
}
