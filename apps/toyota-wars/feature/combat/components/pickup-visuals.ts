// apps/toyota-wars/feature/combat/components/pickup-visuals.ts
import * as THREE from "three";
import { Environment } from "@toyota/models";
import { MAX_PICKUPS, type PickupType } from "@/lib/salvage/drop-director";

/**
 * Decoupled visual interface for world-space salvage pickups.
 * Uses Blender `.glb` ammo & health/repair crates with an automatic primitive
 * fallback if the GLB is still loading or missing.
 */
export interface PickupVisualAdapter {
  readonly object: THREE.Object3D;
  spawn(slot: number, type: PickupType, pos: THREE.Vector3): void;
  update(slot: number, pos: THREE.Vector3, scale: number, alpha: number): void;
  despawn(slot: number): void;
  dispose(): void;
}

const AMMO_COLOR = new THREE.Color("#4a5338");
const REPAIR_COLOR = new THREE.Color("#635c47");
const SCRATCH_MATRIX = new THREE.Matrix4();
const SCRATCH_POS = new THREE.Vector3();
const SCRATCH_QUAT = new THREE.Quaternion();
const SCRATCH_SCALE = new THREE.Vector3();
const ZERO_MATRIX = new THREE.Matrix4().makeScale(0, 0, 0);
const Y_AXIS = new THREE.Vector3(0, 1, 0);

/** Matches the 1.15x visual scale applied to Blender Land Cruisers. */
const GLB_PICKUP_SCALE = 1.25;

/**
 * Prototype fallback: Single 4-slot InstancedMesh of matte-olive crates (1 draw call).
 */
export class PrimitiveCrateVisualAdapter implements PickupVisualAdapter {
  readonly object: THREE.InstancedMesh;
  private readonly geometry: THREE.BoxGeometry;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly yaws = new Float32Array(MAX_PICKUPS);
  private readonly active = new Uint8Array(MAX_PICKUPS);

  constructor() {
    this.geometry = new THREE.BoxGeometry(0.9, 0.45, 0.6);
    this.material = new THREE.MeshStandardMaterial({
      color: "#ffffff",
      roughness: 0.9,
      metalness: 0.08,
    });
    const mesh = new THREE.InstancedMesh(
      this.geometry,
      this.material,
      MAX_PICKUPS,
    );
    mesh.name = "env:salvageCrates";
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    for (let i = 0; i < MAX_PICKUPS; i += 1) {
      mesh.setMatrixAt(i, ZERO_MATRIX);
      mesh.setColorAt(i, AMMO_COLOR);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.object = mesh;
  }

  spawn(slot: number, type: PickupType, pos: THREE.Vector3): void {
    this.active[slot] = 1;
    this.yaws[slot] =
      (slot * 1.37 + pos.x * 0.13 + pos.z * 0.17) % (Math.PI * 2);
    this.object.setColorAt(slot, type === "ammo" ? AMMO_COLOR : REPAIR_COLOR);
    if (this.object.instanceColor) this.object.instanceColor.needsUpdate = true;
    this.update(slot, pos, 1, 1);
  }

  update(slot: number, pos: THREE.Vector3, scale: number, alpha: number): void {
    const effectiveScale = Math.max(0.001, scale * Math.max(0.2, alpha));
    SCRATCH_POS.set(pos.x, pos.y + 0.22 * effectiveScale, pos.z);
    SCRATCH_QUAT.setFromAxisAngle(Y_AXIS, this.yaws[slot]);
    SCRATCH_SCALE.set(effectiveScale, effectiveScale, effectiveScale);
    SCRATCH_MATRIX.compose(SCRATCH_POS, SCRATCH_QUAT, SCRATCH_SCALE);
    this.object.setMatrixAt(slot, SCRATCH_MATRIX);
    this.object.instanceMatrix.needsUpdate = true;
  }

  despawn(slot: number): void {
    if (this.active[slot] === 0) return;
    this.active[slot] = 0;
    this.object.setMatrixAt(slot, ZERO_MATRIX);
    this.object.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}

interface GlbSlotEntry {
  readonly root: THREE.Group;
  ammoGroup: THREE.Group | null;
  repairGroup: THREE.Group | null;
  active: boolean;
  type: PickupType;
  yaw: number;
  lastPos: THREE.Vector3;
  lastScale: number;
  lastAlpha: number;
}

function buildCrateGroup(
  parts: readonly Environment.MergedPickupPart[],
  name: string,
): THREE.Group {
  const group = new THREE.Group();
  group.name = name;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i];
    const mesh = new THREE.Mesh(part.geometry, part.material);
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/**
 * Production Blender `.glb` salvage crate adapter (`pickups.glb`):
 * Pre-allocates 4 pooled slots sharing merged `Pickup_Ammo` and `Pickup_Health`
 * geometries/materials (zero mid-combat allocations). Seamlessly falls back to
 * `PrimitiveCrateVisualAdapter` until `pickups.glb` finishes loading.
 */
export class GlbCrateVisualAdapter implements PickupVisualAdapter {
  readonly object = new THREE.Group();
  private readonly fallback = new PrimitiveCrateVisualAdapter();
  private readonly slots: GlbSlotEntry[] = [];
  private pack: Environment.LoadedPickupPack | null = null;
  private disposed = false;

  constructor(url: string = Environment.DEFAULT_PICKUPS_MODEL_URL) {
    this.object.name = "env:salvagePickups";
    this.object.add(this.fallback.object);

    for (let i = 0; i < MAX_PICKUPS; i += 1) {
      const root = new THREE.Group();
      root.name = `salvage-slot-${i}`;
      root.visible = false;
      this.object.add(root);
      this.slots.push({
        root,
        ammoGroup: null,
        repairGroup: null,
        active: false,
        type: "ammo",
        yaw: 0,
        lastPos: new THREE.Vector3(),
        lastScale: 1,
        lastAlpha: 1,
      });
    }

    void Environment.loadPickupPackGltf(url)
      .then((loaded) => {
        if (this.disposed) return;
        this.attachPack(loaded);
      })
      .catch(() => {
        // Keep primitive box fallback active if pickups.glb is not yet built
      });
  }

  private attachPack(loaded: Environment.LoadedPickupPack): void {
    this.pack = loaded;
    this.fallback.object.visible = false;

    for (let i = 0; i < this.slots.length; i += 1) {
      const s = this.slots[i];
      if (loaded.ammo.length > 0) {
        s.ammoGroup = buildCrateGroup(loaded.ammo, `pickup-ammo-${i}`);
        s.ammoGroup.visible = false;
        s.root.add(s.ammoGroup);
      }
      if (loaded.repair.length > 0) {
        s.repairGroup = buildCrateGroup(loaded.repair, `pickup-repair-${i}`);
        s.repairGroup.visible = false;
        s.root.add(s.repairGroup);
      }
      if (s.active) {
        this.fallback.despawn(i);
        this.syncSlotVisibility(s);
        this.applyTransform(s, s.lastPos, s.lastScale, s.lastAlpha);
      }
    }
  }

  private syncSlotVisibility(s: GlbSlotEntry): void {
    s.root.visible = s.active;
    if (s.ammoGroup) s.ammoGroup.visible = s.active && s.type === "ammo";
    if (s.repairGroup) s.repairGroup.visible = s.active && s.type === "repair";
  }

  private applyTransform(
    s: GlbSlotEntry,
    pos: THREE.Vector3,
    scale: number,
    alpha: number,
  ): void {
    const effectiveScale =
      GLB_PICKUP_SCALE * Math.max(0.001, scale * Math.max(0.2, alpha));
    // Add gentle spin during magnetic pull into the truck bed (when scale < 0.98)
    const pullSpin = scale < 0.98 ? (1 - scale) * Math.PI * 2.2 : 0;
    s.root.position.set(pos.x, pos.y, pos.z);
    s.root.rotation.set(0, s.yaw + pullSpin, 0);
    s.root.scale.setScalar(effectiveScale);
  }

  spawn(slot: number, type: PickupType, pos: THREE.Vector3): void {
    const s = this.slots[slot];
    if (!s) return;
    s.active = true;
    s.type = type;
    s.yaw = (slot * 1.37 + pos.x * 0.13 + pos.z * 0.17) % (Math.PI * 2);
    s.lastPos.copy(pos);
    s.lastScale = 1;
    s.lastAlpha = 1;

    if (!this.pack) {
      this.fallback.spawn(slot, type, pos);
      return;
    }

    this.syncSlotVisibility(s);
    this.applyTransform(s, pos, 1, 1);
  }

  update(slot: number, pos: THREE.Vector3, scale: number, alpha: number): void {
    const s = this.slots[slot];
    if (!s || !s.active) return;
    s.lastPos.copy(pos);
    s.lastScale = scale;
    s.lastAlpha = alpha;

    if (!this.pack) {
      this.fallback.update(slot, pos, scale, alpha);
      return;
    }

    this.applyTransform(s, pos, scale, alpha);
  }

  despawn(slot: number): void {
    const s = this.slots[slot];
    if (!s) return;
    s.active = false;
    s.root.visible = false;
    if (s.ammoGroup) s.ammoGroup.visible = false;
    if (s.repairGroup) s.repairGroup.visible = false;
    this.fallback.despawn(slot);
  }

  dispose(): void {
    this.disposed = true;
    this.fallback.dispose();
  }
}

const PULSE_DURATION_SEC = 0.35;
const PULSE_START_SCALE = 1.0;
const PULSE_END_SCALE = 3.8;
const PULSE_START_ALPHA = 0.6;

type PulseSlot = {
  active: boolean;
  age: number;
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
};

/**
 * Pooled ground shockwave ring confirming salvage collection (expands 1.0m -> 3.8m over 0.35s).
 */
export class PickupPulseRingPool {
  readonly group = new THREE.Group();
  private readonly geometry: THREE.RingGeometry;
  private readonly slots: PulseSlot[] = [];

  constructor() {
    this.group.name = "fx:salvagePulseRings";
    this.geometry = new THREE.RingGeometry(0.82, 1.0, 28);
    this.geometry.rotateX(-Math.PI / 2);

    for (let i = 0; i < MAX_PICKUPS; i += 1) {
      const material = new THREE.MeshBasicMaterial({
        color: "#f0a846",
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this.geometry, material);
      mesh.visible = false;
      mesh.renderOrder = 3;
      this.group.add(mesh);
      this.slots.push({ active: false, age: 0, mesh });
    }
  }

  trigger(x: number, y: number, z: number, type: PickupType): void {
    let target = this.slots.find((s) => !s.active);
    if (!target) {
      target = this.slots.reduce((a, b) => (b.age > a.age ? b : a));
    }
    target.active = true;
    target.age = 0;
    target.mesh.position.set(x, y + 0.08, z);
    target.mesh.scale.setScalar(PULSE_START_SCALE);
    target.mesh.material.color.set(type === "repair" ? "#f0a846" : "#f5f4f0");
    target.mesh.material.opacity = PULSE_START_ALPHA;
    target.mesh.visible = true;
  }

  step(dt: number): void {
    for (let i = 0; i < this.slots.length; i += 1) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= PULSE_DURATION_SEC) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      const t = s.age / PULSE_DURATION_SEC;
      const eased = 1 - (1 - t) * (1 - t);
      s.mesh.scale.setScalar(
        PULSE_START_SCALE + (PULSE_END_SCALE - PULSE_START_SCALE) * eased,
      );
      s.mesh.material.opacity = PULSE_START_ALPHA * (1 - t);
    }
  }

  clear(): void {
    for (const s of this.slots) {
      s.active = false;
      s.age = 0;
      s.mesh.visible = false;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    for (const s of this.slots) {
      s.mesh.material.dispose();
    }
  }
}
