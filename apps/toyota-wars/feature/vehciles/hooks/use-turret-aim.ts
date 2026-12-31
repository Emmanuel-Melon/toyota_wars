// apps/toyota-wars/feature/vehciles/hooks/use-turret-aim.ts
import { useFrame } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import * as THREE from "three";
import {
  applyTurretAim,
  dampAngle,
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
  /** Override static pitch offset (e.g. `0` for level-built Blender GLB mounts). */
  pitchOffset?: number;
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
  pitchOffset,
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

    const allowsBarrelKick = mount !== "rocketPod";
    const resolvedPitchOffset =
      pitchOffset ?? Vehicle.MOUNT_PITCH_OFFSET[mount];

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
        slideRef.current.position.z = allowsBarrelKick
          ? -recoilRef.current.barrel * Vehicle.BARREL_KICK
          : 0;
      }
      return;
    }

    wasCelebrating.current = false;
    const aimTarget = aimTargetRef?.current ?? null;
    if (!aimTarget) {
      yaw.rotation.y = dampAngle(
        yaw.rotation.y,
        0,
        aimLimits.yawSmoothing,
        delta,
      );
      pitch.rotation.x = THREE.MathUtils.damp(
        pitch.rotation.x,
        -resolvedPitchOffset,
        aimLimits.pitchSmoothing,
        delta,
      );
      if (aimAlignedRef) aimAlignedRef.current = false;
      if (slideRef.current && recoilRef) {
        slideRef.current.position.z = allowsBarrelKick
          ? -recoilRef.current.barrel * Vehicle.BARREL_KICK
          : 0;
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
      resolvedPitchOffset,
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
      slideRef.current.position.z = allowsBarrelKick
        ? -recoilRef.current.barrel * Vehicle.BARREL_KICK
        : 0;
    }
  });
}
