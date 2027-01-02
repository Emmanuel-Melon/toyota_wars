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
import { coreSquadMemberForUnitId } from "@/lib/squad/player-squad";
import type { VehicleModelId } from "@/lib/vehicles/vehicle.types";
import { hashUnitId } from "@/feature/vehciles/hooks/use-wreck-visual";
import { getWreckProfile } from "@/lib/vehicles/wreck-profile";
import { useVehicleEffects } from "@/feature/vehciles/hooks/use-vehicle-effects";
import { useTurretAim } from "@/feature/vehciles/hooks/use-turret-aim";
import { applyVehicleLivery } from "@/components/applyVehicleLivery";
import { VehicleDamageSmokeFx } from "@/feature/effects/components/vehicle-damage-smoke.fx";
import { MuzzleCluster } from "./bed-weapon/muzzle-cluster";
import { TankPart } from "./tank-part";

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
const GLB_SCALE_BY_MODEL: Record<VehicleModelId, number> = {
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

const WHEEL_INDEX_FOR_CORNER: Record<Vehicle.VehicleWheelCorner, 0 | 1 | 2 | 3> = {
  FL: 0,
  FR: 1,
  RL: 2,
  RR: 3,
};

export function glbWeaponUrlFor(weaponId?: WeaponId): string | undefined {
  return weaponId ? GLB_WEAPON_URLS[weaponId] : undefined;
}

export function glbScaleForModel(model: VehicleModelId): number {
  return GLB_SCALE_BY_MODEL[model] ?? 1.15;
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
    team,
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
    onChassisReady,
  } = useVehicleContext();

  const resolvedScale = scale ?? glbScaleForModel(model);
  const wreckProfile = useMemo(() => getWreckProfile(unitId), [unitId]);
  const liverySeed = useMemo(() => (Math.abs(hashUnitId(unitId)) || 1), [unitId]);
  const squadBadge = useMemo(() => {
    if (team !== "ally") return null;
    const member = coreSquadMemberForUnitId(unitId);
    if (!member) return null;
    return { slot: member.slot, label: member.shortLabel };
  }, [team, unitId]);

  const wreckGroupRef = useRef<THREE.Group>(null);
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

  // Apply base faction palette (crew/weapons) or charred wreck materials, then
  // layer procedural desert weathering, Arabic decals, and tactical props when intact.
  useEffect(() => {
    rig.applyPalette(palette, wrecked, {
      tone: wreckProfile.wreckTone,
      keepWeapon: wreckProfile.weaponMode !== "hidden",
    });
    if (wrecked) return;
    const disposeLivery = applyVehicleLivery(
      [rig.bodyGroup, rig.wheelsRoot],
      team,
      liverySeed,
    );
    return disposeLivery;
  }, [liverySeed, palette, rig, team, wreckProfile, wrecked]);

  // Hide variation-blown wheels once the wreck chars
  useEffect(() => {
    for (let i = 0; i < rig.wheels.length; i += 1) {
      const w = rig.wheels[i];
      if (wrecked) {
        const blown = wreckProfile.detachedWheels.includes(w.key);
        w.steerGroup.visible = !blown;
      } else {
        const part = WHEEL_PART_FOR_CORNER[w.key];
        w.steerGroup.visible = !isPartDestroyed(
          partHealth?.[part],
          part,
          maxHealth,
        );
      }
    }
  }, [maxHealth, partHealth, rig.wheels, wreckProfile, wrecked]);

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
    wreckGroupRef,
    vehicleRef,
    muzzleRef,
    recoilRef,
    motionRef,
    maxHealth,
    partHealth,
    model,
    destructionActive,
    destructionSeed: hashUnitId(unitId),
    wreckProfile,
    weaponRoot: rig.weaponRoot,
    mountSocketPosition: rig.mountSocketPosition,
    turretYaw: rig.turretYaw,
    turretPitch: rig.turretPitch,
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

  const restWheelYByCorner = useMemo(() => {
    const map: Record<Vehicle.VehicleWheelCorner, number> = {
      FL: chassis.wheelRadius,
      FR: chassis.wheelRadius,
      RL: chassis.wheelRadius,
      RR: chassis.wheelRadius,
    };
    for (let i = 0; i < chassis.wheelMounts.length; i += 1) {
      const m = chassis.wheelMounts[i];
      map[m.key] = m.position[1];
    }
    return map;
  }, [chassis]);

  useEffect(() => {
    onChassisReady?.(chassis.wheelMounts, chassis.wheelRadius, resolvedScale);
  }, [chassis, onChassisReady, resolvedScale]);

  // Drive unsprung wheel suspension travel, front-axle steering & spin from motionRef
  useFrame((_, delta) => {
    const m = motionRef?.current;
    if (!m || wrecked) return;
    const wheelStates = m.wheels;
    if (!wheelStates) {
      const effectiveRadius = chassis.wheelRadius * resolvedScale;
      wheelAngleRef.current +=
        (m.speed / Math.max(0.1, effectiveRadius)) * delta;
    }

    const invScale = 1 / Math.max(0.01, resolvedScale);
    for (let i = 0; i < rig.wheels.length; i += 1) {
      const w = rig.wheels[i];
      const part = WHEEL_PART_FOR_CORNER[w.key];
      const detached = isPartDestroyed(partHealth?.[part], part, maxHealth);
      w.steerGroup.visible = !detached;
      if (detached) continue;

      const restY = restWheelYByCorner[w.key];
      if (wheelStates) {
        const ws = wheelStates[WHEEL_INDEX_FOR_CORNER[w.key]];
        w.steerGroup.position.y = restY + ws.suspensionOffset * invScale;
        w.steerGroup.rotation.y = w.steers ? ws.steerAngle : 0;
        w.spinGroup.rotation.x = ws.spinAngle;
      } else {
        w.steerGroup.position.y = restY;
        w.spinGroup.rotation.x = wheelAngleRef.current;
        w.steerGroup.rotation.y = w.steers ? m.steer : 0;
      }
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
      {/* Rollover/flip wrecks rotate chassis + axles together; normal driving keeps wheels unsprung */}
      <group ref={wreckGroupRef}>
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
            health={wrecked ? 0 : health}
            maxHealth={maxHealth}
            team={team}
            squadBadge={squadBadge}
            barPosition={[0, 2.35, 0]}
            showHealthBar={showHealthBar && !wrecked}
          >
            <VehicleDamageSmokeFx />
          </TankPart>
        </group>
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
 * Production merged Blender GLB vehicle renderer.
 * Uses shared merged geometries and cached faction materials from @toyota/models.
 */
export function GlbVehicle(props: GlbVehicleProps) {
  const { weapon } = useVehicleContext();
  const weaponUrl = glbWeaponUrlFor(weapon?.id);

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
          console.warn(
            `[GlbVehicle] Failed to load weapon GLB (${weaponUrl}):`,
            err,
          );
        }
      });
    return () => {
      active = false;
    };
  }, [weaponUrl]);

  if (!chassis || (weaponUrl && !weaponRig)) {
    return null;
  }

  return (
    <GlbVehicleInner chassis={chassis} weaponRig={weaponRig} {...props} />
  );
}
