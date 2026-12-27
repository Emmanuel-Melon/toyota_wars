// apps/toyota-wars/feature/vehciles/hooks/use-turret-aim.ts
import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import type * as THREE from "three";
import {
  applyTurretAim,
  isMuzzleAimedAt,
  type TurretAimLimits,
  type WeaponMountKind,
} from "@toyota/combat";
import { Vehicle } from "@toyota/models";
import { useVehicleRefs } from "@/store/vehicle/vehicle-selectors";

type Params = {
  yawRef: RefObject<THREE.Group | null>;
  pitchRef: RefObject<THREE.Group | null>;
  slideRef: RefObject<THREE.Group | null>;
  mount: WeaponMountKind;
  disabled: boolean;
  aimLimits: TurretAimLimits;
  muzzleRef?: RefObject<THREE.Object3D | null>;
  aimTargetRef?: RefObject<THREE.Vector3 | null>;
};

/** Drives turret yaw/pitch, celebration spin, recoil slide, and aim alignment. */
export function useTurretAim({
  yawRef,
  pitchRef,
  slideRef,
  mount,
  disabled,
  aimLimits,
  muzzleRef,
  aimTargetRef,
}: Params) {
  const wasCelebrating = useRef(false);
  const { vehicleRef, recoilRef, celebrationRef, aimAlignedRef } =
    useVehicleRefs();

  useFrame((_, delta) => {
    const yaw = yawRef.current;
    const pitch = pitchRef.current;
    if (!yaw || !pitch) return;

    if (disabled) {
      pitch.rotation.x = 0.45;
      wasCelebrating.current = false;
      if (aimAlignedRef) aimAlignedRef.current = false;
      if (slideRef.current && recoilRef) slideRef.current.position.z = 0;
      return;
    }

    const celebration = celebrationRef?.current;
    if (celebration?.active) {
      if (aimAlignedRef) aimAlignedRef.current = false;
      if (!wasCelebrating.current) {
        celebration.setSpinAngle(yaw.rotation.y);
        wasCelebrating.current = true;
      }
      yaw.rotation.y = celebration.spinAngle;
      pitch.rotation.x +=
        (celebration.pitch - pitch.rotation.x) * Math.min(1, delta * 10);
      if (slideRef.current && recoilRef) {
        slideRef.current.position.z =
          -recoilRef.current.barrel * Vehicle.BARREL_KICK;
      }
      return;
    }

    wasCelebrating.current = false;
    const aimTarget = aimTargetRef?.current ?? null;
    if (!aimTarget) {
      const k = Math.min(1, delta * 6);
      yaw.rotation.y += (0 - yaw.rotation.y) * k;
      pitch.rotation.x += (0 - pitch.rotation.x) * k;
      if (aimAlignedRef) aimAlignedRef.current = false;
      if (slideRef.current && recoilRef) {
        slideRef.current.position.z =
          -recoilRef.current.barrel * Vehicle.BARREL_KICK;
      }
      return;
    }
    applyTurretAim(
      yaw,
      pitch,
      vehicleRef?.current?.rotation.y ?? 0,
      aimTarget,
      aimLimits,
      delta,
      (recoilRef?.current.barrel ?? 0) * 0.35,
      Vehicle.MOUNT_PITCH_OFFSET[mount],
      muzzleRef?.current ?? null,
    );
    if (aimAlignedRef) {
      aimAlignedRef.current = isMuzzleAimedAt(
        muzzleRef?.current ?? null,
        aimTarget,
        undefined,
        aimLimits.ballistic,
      );
    }
    if (slideRef.current && recoilRef) {
      slideRef.current.position.z =
        -recoilRef.current.barrel * Vehicle.BARREL_KICK;
    }
  });
}
