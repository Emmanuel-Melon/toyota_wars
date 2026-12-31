// apps/toyota-wars/feature/vehciles/components/glb-vehicle.tsx
"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal, useFrame } from "@react-three/fiber";
import type * as THREE from "three";
import { Vehicle } from "@toyota/models";
import {
  BASE_TURRET_LIMITS,
  createTurretAimLimits,
  isPartDestroyed,
  type VehiclePart,
  type WeaponId,
  type WeaponMuzzleEmitter,
} from "@toyota/combat";
import { useVehicleContext } from "@/store/vehicle/vehicle-selectors";
import { RIDE_HEIGHT } from "@/lib/vehicles/ride-height";
import type { VehicleModelId } from "@/lib/vehicles/vehicle.types";
import { hashUnitId } from "@/feature/vehciles/hooks/use-wreck-visual";
import { useVehicleEffects } from "@/feature/vehciles/hooks/use-vehicle-effects";
import { useTurretAim } from "@/feature/vehciles/hooks/use-turret-aim";
import { PlayerDamageSmokeFx } from "@/feature/effects/components/vehicle-damage-smoke.fx";
import { MuzzleCluster } from "./bed-weapon/muzzle-cluster";
import { TankPart } from "./tank-part";
import { Vehicle as ProceduralVehicle } from "./vehicle";

export const GLB_LANDCRUISER_CHASSIS_URL =
  "/models/vehicles/landcruiser_zu23_military.glb";
export const GLB_WEAPON_DSHK_URL =
  "/models/vehicles/weapon_dshk_military.glb";
export const GLB_WEAPON_TYPE63_URL =
  "/models/vehicles/weapon_type63_military.glb";

const GLB_WEAPON_URLS: Partial<Record<WeaponId, string>> = {
  // ZU-23 is already embedded in GLB_LANDCRUISER_CHASSIS_URL (zero duplicate fetch)
  dshk: GLB_WEAPON_DSHK_URL,
  type63: GLB_WEAPON_TYPE63_URL,
};

/** Visual scale applied to the true-scale Blender 70-series Land Cruiser. */
const GLB_SCALE_BY_MODEL: Partial<Record<VehicleModelId, number>> = {
  "land-cruiser": 1.15,
  hilux: 1.06,
  hiace: 1.15,
  radar: 1.15,
};

const WHEEL_PART_FOR_CORNER: Record<Vehicle.VehicleWheelCorner, VehiclePart> = {
  FL: "wheelFL",
  FR: "wheelFR",
  RL: "wheelRL",
  RR: "wheelRR",
};

export function isGlbDisabledByUrl(): boolean {
  return (
    typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("glb") === "0"
  );
}

/**
 * Returns true when this chassis + weapon loadout has a merged Blender GLB
 * available (Land Cruiser ZU-23, Hilux DShK, and Hiace/Support Type-63).
 */
export function supportsGlbVehicle(
  model: VehicleModelId,
  weaponId?: WeaponId,
): boolean {
  if (isGlbDisabledByUrl()) return false;
  if (
    model !== "land-cruiser" &&
    model !== "hilux" &&
    model !== "hiace" &&
    model !== "radar"
  ) {
    return false;
  }
  if (
    weaponId &&
    weaponId !== "zu23" &&
    weaponId !== "dshk" &&
    weaponId !== "type63"
  ) {
    return false;
  }
  return true;
}

export function preloadAllVehicleGlbs(): void {
  Vehicle.preloadMergedVehicleAssets(
    [GLB_LANDCRUISER_CHASSIS_URL],
    [GLB_WEAPON_DSHK_URL, GLB_WEAPON_TYPE63_URL],
  );
}

type GlbVehicleProps = {
  position?: [number, number, number];
  rotationY?: number;
  scale?: number;
  showHealthBar?: boolean;
  children?: ReactNode;
};

function GlbVehicleInner({
  chassis,
  weaponRig,
  position = [0, 0, 0],
  rotationY = 0,
  scale,
  showHealthBar = true,
  children,
}: GlbVehicleProps & {
  chassis: Vehicle.MergedVehicleChassis;
  weaponRig: Vehicle.MergedWeaponRig | null;
}) {
  const {
    unitId,
    palette,
    model,
    weapon,
    health,
    maxHealth,
    partHealth,
    wrecked,
    destructionActive,
    vehicleRef,
    muzzleRef,
    aimTargetRef,
    motionRef,
    recoilRef,
  } = useVehicleContext();

  const resolvedScale = scale ?? GLB_SCALE_BY_MODEL[model] ?? 1.15;

  const bodyRef = useRef<THREE.Group>(null);
  const yawRef = useRef<THREE.Group | null>(null);
  const pitchRef = useRef<THREE.Group | null>(null);
  const slideRef = useRef<THREE.Group | null>(null);
  const wheelAngleRef = useRef(0);

  // Instantiate once per (chassis, weaponRig); geometry & faction materials are shared globally.
  const rig = useMemo(
    () =>
      Vehicle.instantiateMergedVehicle(chassis, weaponRig, palette, wrecked),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chassis, weaponRig],
  );

  // Swap cached faction palette or charred wreck materials in-place (zero allocations)
  useEffect(() => {
    rig.applyPalette(palette, wrecked);
  }, [palette, rig, wrecked]);

  // Bind merged Blender turret pivots & muzzle anchor to gameplay hooks
  useEffect(() => {
    yawRef.current = rig.turretYaw;
    pitchRef.current = rig.turretPitch;
    slideRef.current = rig.barrelSlide;
    if (muzzleRef && rig.muzzleAnchor) {
      muzzleRef.current = rig.muzzleAnchor;
    }
    return () => {
      if (muzzleRef && muzzleRef.current === rig.muzzleAnchor) {
        muzzleRef.current = null;
      }
    };
  }, [muzzleRef, rig]);

  useVehicleEffects({
    bodyRef,
    vehicleRef,
    muzzleRef,
    recoilRef,
    motionRef,
    maxHealth,
    partHealth,
    model,
    destructionActive,
    destructionSeed: hashUnitId(unitId),
  });

  const mount = weapon?.visual.mount ?? "autocannon";
  const turretHealth = partHealth?.turret ?? health;
  const aimLimits = useMemo(
    () => (weapon ? createTurretAimLimits(weapon) : BASE_TURRET_LIMITS),
    [weapon],
  );

  useTurretAim({
    yawRef,
    pitchRef,
    slideRef,
    mount,
    disabled: wrecked || turretHealth <= 0,
    aimLimits,
    pitchOffset: 0,
    muzzleRef,
    aimTargetRef,
  });

  // Drive unsprung wheel spin & front-axle steering from motionRef
  useFrame((_, delta) => {
    const m = motionRef?.current;
    if (!m || wrecked) return;
    const effectiveRadius = chassis.wheelRadius * resolvedScale;
    wheelAngleRef.current += (m.speed / Math.max(0.1, effectiveRadius)) * delta;

    for (let i = 0; i < rig.wheels.length; i += 1) {
      const w = rig.wheels[i];
      const part = WHEEL_PART_FOR_CORNER[w.key];
      const detached = isPartDestroyed(partHealth?.[part], part, maxHealth);
      w.steerGroup.visible = !detached;
      if (detached) continue;
      w.spinGroup.rotation.x = wheelAngleRef.current;
      w.steerGroup.rotation.y = w.steers ? m.steer : 0;
    }
  });

  const { muzzleZ, muzzleOffsets } = useMemo(() => {
    const list = rig.muzzles;
    if (list.length === 0) {
      return {
        muzzleZ: 1.85,
        muzzleOffsets: [{ right: 0, up: 0.02 }] as WeaponMuzzleEmitter[],
      };
    }
    const avgZ = list.reduce((sum, m) => sum + m[2], 0) / list.length;
    const offsets: WeaponMuzzleEmitter[] = list.map((m) => ({
      right: m[0],
      up: m[1],
    }));
    return { muzzleZ: avgZ, muzzleOffsets: offsets };
  }, [rig.muzzles]);

  return (
    <group ref={vehicleRef} position={position} rotation={[0, rotationY, 0]}>
      {/* Unsprung wheels stay planted on terrain at y = -RIDE_HEIGHT */}
      <group position={[0, -RIDE_HEIGHT, 0]} scale={resolvedScale}>
        <primitive object={rig.wheelsRoot} />
      </group>

      {/* Sprung hull + turret rock on firing recoil & suspension */}
      <group ref={bodyRef}>
        <group position={[0, -RIDE_HEIGHT, 0]} scale={resolvedScale}>
          <primitive object={rig.bodyGroup} />
        </group>

        <TankPart
          position={[0, Vehicle.PICKUP.baseY, 0]}
          health={wrecked ? 0 : (partHealth?.body ?? health)}
          maxHealth={maxHealth}
          barColor={palette.body}
          barPosition={[0, 1.95, 0]}
          showHealthBar={showHealthBar && !wrecked}
        >
          <PlayerDamageSmokeFx />
        </TankPart>
      </group>

      {/* Muzzle flash & smoke portaled straight onto merged Barrel_Slide */}
      {!wrecked && rig.barrelSlide
        ? createPortal(
            <MuzzleCluster muzzleZ={muzzleZ} muzzleOffsets={muzzleOffsets} />,
            rig.barrelSlide,
          )
        : null}

      {!wrecked && children}
    </group>
  );
}

/**
 * Production merged Blender GLB vehicle renderer (Pass 2).
 * Uses shared merged geometries and cached faction materials from @toyota/models,
 * falling back seamlessly to procedural <Vehicle /> while assets finish loading.
 */
export function GlbVehicle(props: GlbVehicleProps) {
  const { weapon } = useVehicleContext();
  const weaponUrl = weapon?.id ? GLB_WEAPON_URLS[weapon.id] : undefined;

  const [chassis, setChassis] = useState<Vehicle.MergedVehicleChassis | null>(
    null,
  );
  const [weaponRig, setWeaponRig] = useState<Vehicle.MergedWeaponRig | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    Vehicle.loadMergedVehicleChassis(GLB_LANDCRUISER_CHASSIS_URL)
      .then((loaded) => {
        if (active) setChassis(loaded);
      })
      .catch((err) => {
        if (process.env.NODE_ENV !== "production") {
          console.warn("[GlbVehicle] Failed to load chassis GLB:", err);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!weaponUrl) {
      setWeaponRig(null);
      return;
    }
    let active = true;
    Vehicle.loadMergedWeaponRig(weaponUrl)
      .then((loaded) => {
        if (active) setWeaponRig(loaded);
      })
      .catch((err) => {
        if (process.env.NODE_ENV !== "production") {
          console.warn(`[GlbVehicle] Failed to load weapon GLB (${weaponUrl}):`, err);
        }
      });
    return () => {
      active = false;
    };
  }, [weaponUrl]);

  if (!chassis || (weaponUrl && !weaponRig)) {
    return <ProceduralVehicle {...props} />;
  }

  return (
    <GlbVehicleInner chassis={chassis} weaponRig={weaponRig} {...props} />
  );
}
