// apps/toyota-wars/store/vehicle/vehicle-selectors.ts
"use client";

import { usePickStoreKeys } from "../store-selectors";
import type { VehicleState } from "./vehicle-store";
import { useVehicleStoreApi } from "./vehicle-store-provider";

const FULL_VEHICLE_KEYS = [
  "unitId",
  "team",
  "palette",
  "model",
  "platform",
  "weapon",
  "health",
  "maxHealth",
  "partHealth",
  "wrecked",
  "destructionActive",
  "vehicleRef",
  "muzzleRef",
  "aimTargetRef",
  "aimAlignedRef",
  "celebrationRef",
  "motionRef",
  "recoilRef",
  "onChassisReady",
] as const;

const IDENTITY_KEYS = [
  "unitId",
  "team",
  "palette",
  "model",
  "platform",
  "weapon",
] as const;

const DAMAGE_KEYS = [
  "health",
  "maxHealth",
  "partHealth",
  "wrecked",
  "destructionActive",
] as const;

const REF_KEYS = [
  "vehicleRef",
  "muzzleRef",
  "aimTargetRef",
  "aimAlignedRef",
  "celebrationRef",
  "motionRef",
  "recoilRef",
  "onChassisReady",
] as const;

/** Drop-in replacement for the full vehicle state object. */
export function useVehicleContext(): VehicleState {
  return usePickStoreKeys(useVehicleStoreApi(), FULL_VEHICLE_KEYS);
}

/** Static identity and visual config — won't re-render when health or wreck flags change. */
export function useVehicleIdentity() {
  return usePickStoreKeys(useVehicleStoreApi(), IDENTITY_KEYS);
}

/** Damage, wreck, and destruction state for smoke/fire/damage overlays. */
export function useVehicleDamage() {
  return usePickStoreKeys(useVehicleStoreApi(), DAMAGE_KEYS);
}

/** Mutable refs for useFrame hooks — completely isolated from health/wreck re-renders. */
export function useVehicleRefs() {
  return usePickStoreKeys(useVehicleStoreApi(), REF_KEYS);
}
