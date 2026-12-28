"use client";

import { useMemo, useRef } from "react";
import type * as THREE from "three";
import { StaticBatch, Vehicle, Weapons } from "@toyota/models";
import {
  BASE_TURRET_LIMITS,
  createTurretAimLimits,
  DEFAULT_MUZZLES,
} from "@toyota/combat";
import { useVehicleIdentity } from "@/store/vehicle/vehicle-selectors";
import { VEHICLE_MODELS } from "@/lib/vehicles/vehicle.config";
import type { BedWeaponProps } from "./types";
import { useTurretAim } from "../../hooks/use-turret-aim";
import { MuzzleCluster } from "./muzzle-cluster";
import { TankPart } from "../tank-part";

// bed-weapon.tsx
const LOADER_MOUNTS = new Set(["autocannon"]); // outside the component, typed from your mount union

export function BedWeapon({
  palette,
  health,
  maxHealth,
  muzzleRef,
  aimTargetRef,
}: BedWeaponProps) {
  const yawRef = useRef<THREE.Group>(null);
  const pitchRef = useRef<THREE.Group>(null);
  const slideRef = useRef<THREE.Group>(null);

  const { weapon, model } = useVehicleIdentity();
  const mount = weapon?.visual.mount ?? "autocannon";
  const muzzleZ = Vehicle.MOUNT_MUZZLE_Z[mount];
  const muzzleOffsets = weapon?.muzzles ?? DEFAULT_MUZZLES;
  const disabled = health <= 0;
  const aimLimits = useMemo(
    () => (weapon ? createTurretAimLimits(weapon) : BASE_TURRET_LIMITS),
    [weapon],
  );

  useTurretAim({
    yawRef,
    pitchRef,
    slideRef,
    mount,
    disabled,
    aimLimits,
    muzzleRef,
    aimTargetRef,
  });

  const crew =
    mount === "rocketPod" ? null : (
      <StaticBatch batchKey={mount}>
        <Vehicle.CrewGunner role="gunner" batch={false} />
        {LOADER_MOUNTS.has(mount) && (
          <Vehicle.CrewGunner role="loader" batch={false} />
        )}
      </StaticBatch>
    );

  return (
    <TankPart
      position={VEHICLE_MODELS[model].frame.mountPosition}
      health={health}
      maxHealth={maxHealth}
      barColor={palette.accent}
      barPosition={[0, 1.95, 0]}
      showHealthBar={false}
    >
      <Vehicle.BedMount
        palette={palette}
        mount={mount}
        yawRef={yawRef}
        pitchRef={pitchRef}
        slideRef={slideRef}
        muzzleRef={muzzleRef}
        muzzleZ={muzzleZ}
        weapon={<Weapons.WeaponMount kind={mount} palette={palette} />}
        gunner={crew}
        effects={
          <MuzzleCluster muzzleZ={muzzleZ} muzzleOffsets={muzzleOffsets} />
        }
      />
    </TankPart>
  );
}
