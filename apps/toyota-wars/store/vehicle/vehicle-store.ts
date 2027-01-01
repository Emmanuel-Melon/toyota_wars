// apps/toyota-wars/store/vehicle/vehicle-store.ts
import type { RefObject } from "react";
import { createStore } from "zustand/vanilla";
import type * as THREE from "three";
import type {
  Team,
  VehiclePart,
  WeaponCelebrationSystem,
  WeaponConfig,
} from "@toyota/combat";
import type { VehiclePalette } from "@/lib/palettes";
import type {
  VehicleModelId,
  VehiclePlatformId,
} from "@/lib/vehicles/vehicle.types";
import type { VehicleMotion } from "@/lib/vehicles/vehicle.motion";
import type { GlbWheelMountLike } from "@/lib/vehicles/raycast-vehicle.body";
import type { RecoilRef } from "@/feature/vehciles/hooks/use-wreck-visual";

export type VehiclePartHealth = Partial<Record<VehiclePart, number>>;

export type { VehicleMotion };

export interface VehicleState {
  unitId: string;
  team: Team;
  palette: VehiclePalette;
  model: VehicleModelId;
  platform?: VehiclePlatformId;
  weapon?: WeaponConfig;
  health: number;
  maxHealth: number;
  partHealth?: VehiclePartHealth;
  wrecked: boolean;
  destructionActive?: boolean;
  // Refs shared down the vehicle tree
  vehicleRef?: RefObject<THREE.Group | null>;
  muzzleRef?: RefObject<THREE.Object3D | null>;
  aimTargetRef?: RefObject<THREE.Vector3 | null>;
  aimAlignedRef?: RefObject<boolean>;
  celebrationRef?: RefObject<WeaponCelebrationSystem>;
  motionRef?: RefObject<VehicleMotion>;
  /** Barrel/vehicle recoil state; absent on vehicles without recoil effects. */
  recoilRef?: RecoilRef;
  /** Optional hook invoked when GLB wheel mounts finish loading to calibrate raycast anchors. */
  onChassisReady?: (
    mounts: readonly GlbWheelMountLike[],
    wheelRadius: number,
    scale: number,
  ) => void;
}

export interface VehicleStoreState extends VehicleState {
  syncVehicleState: (next: VehicleState) => void;
}

export function createVehicleStore(initialState: VehicleState) {
  return createStore<VehicleStoreState>()((set) => ({
    ...initialState,
    syncVehicleState: (next) => set(next),
  }));
}
