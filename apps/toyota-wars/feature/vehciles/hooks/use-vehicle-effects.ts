// apps/toyota-wars/feature/vehciles/hooks/use-vehicle-effects.ts
import { useDust } from "@/feature/effects/components/dust-system";
import { getFailureState } from "@/lib/game/failure-sequence";
import type { VehicleMotion } from "@/feature/vehciles/vehicles.utils";
import {
  DESTRUCTION_DURATION,
  type RecoilRef,
} from "@/feature/vehciles/hooks/use-wreck-visual";
import type { WreckProfile } from "@/lib/vehicles/wreck-profile";
import type { VehiclePartHealth } from "@/store/vehicle/vehicle-store";
import { isPartDestroyed, type VehiclePart } from "@toyota/combat";
import { VEHICLE_MODELS } from "@/lib/vehicles/vehicle.config";
import type { VehicleModelId } from "@/lib/vehicles/vehicle.types";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";

type Spring = { x: number; v: number };
const spring = (): Spring => ({ x: 0, v: 0 });
const step = (s: Spring, k: number, c: number, dt: number) => {
  s.v += (-k * s.x - c * s.v) * dt;
  s.x += s.v * dt;
};

const _p = new THREE.Vector3();
const _d = new THREE.Vector3();
const _w = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export function useVehicleEffects({
  bodyRef,
  wreckGroupRef,
  vehicleRef,
  muzzleRef,
  recoilRef,
  motionRef,
  maxHealth,
  partHealth,
  model,
  destructionActive = false,
  destructionSeed = 0.5,
  wreckProfile,
  weaponRoot,
  mountSocketPosition,
  turretYaw,
  turretPitch,
}: {
  bodyRef: RefObject<THREE.Group | null>;
  wreckGroupRef?: RefObject<THREE.Group | null>;
  vehicleRef?: RefObject<THREE.Group | null>;
  muzzleRef?: RefObject<THREE.Object3D | null>;
  recoilRef?: RecoilRef;
  motionRef?: RefObject<VehicleMotion>;
  maxHealth: number;
  partHealth?: VehiclePartHealth;
  model: VehicleModelId;
  destructionActive?: boolean;
  destructionSeed?: number;
  wreckProfile?: WreckProfile;
  weaponRoot?: THREE.Group | null;
  mountSocketPosition?: readonly [number, number, number];
  turretYaw?: THREE.Group | null;
  turretPitch?: THREE.Group | null;
}) {
  const dust = useDust();
  const frame = VEHICLE_MODELS[model].frame;
  const pitch = useRef(spring());
  const back = useRef(spring());
  const roll = useRef(spring());
  const shake = useRef(0);
  const trail = useRef(0);
  const destruction = useRef(0);

  const fallbackPose = useMemo(() => {
    const flip = destructionSeed < 0.5 ? -1 : 1;
    const phase = destructionSeed * Math.PI * 2;
    return {
      rollWholeChassis: false,
      pitch: 0.26 + destructionSeed * 0.46,
      roll: flip * (0.4 + ((destructionSeed * 7) % 1) * 0.52),
      yaw: flip * (0.1 + destructionSeed * 0.22),
      offsetY: -(0.3 + ((destructionSeed * 13) % 1) * 0.2),
      driftX: Math.sin(phase) * 0.45,
      driftZ: Math.cos(phase * 2) * 0.5,
      blastHop: 0.35,
      phase,
    };
  }, [destructionSeed]);

  useEffect(() => {
    if (!destructionActive) {
      destruction.current = 0;
      const wg = wreckGroupRef?.current;
      if (wg) {
        wg.position.set(0, 0, 0);
        wg.rotation.set(0, 0, 0);
      }
      if (weaponRoot && mountSocketPosition) {
        weaponRoot.position.set(
          mountSocketPosition[0],
          mountSocketPosition[1],
          mountSocketPosition[2],
        );
        weaponRoot.rotation.set(0, 0, 0);
      }
    }
  }, [destructionActive, mountSocketPosition, weaponRoot, wreckGroupRef]);

  const wheelPart = (z: number, side: number): VehiclePart =>
    `${z === (frame.axles.find((a) => a.steers) ?? frame.axles[0]).z ? "wheelF" : "wheelR"}${side > 0 ? "L" : "R"}` as VehiclePart;

  const wheelActive = (z: number, side: number) => {
    const part = wheelPart(z, side);
    return !isPartDestroyed(partHealth?.[part], part, maxHealth);
  };

  const wheelContact = (
    vehicle: THREE.Group,
    side: number,
    z: number,
    out: THREE.Vector3,
  ) =>
    vehicle.localToWorld(
      out.set(side * frame.trackHalfWidth, frame.axleY - frame.wheelRadius, z),
    );

  useFrame((_, rawDelta) => {
    const body = bodyRef.current;
    const vehicle = vehicleRef?.current;
    if (!body || !vehicle) return;
    const dt = Math.min(rawDelta, 1 / 30) * getFailureState().timeScale;
    const r = recoilRef?.current;

    if (r && r.pending > 0) {
      const s = Math.min(r.pending, 5);
      r.pending = 0;

      pitch.current.v += 0.42 * s * 0.35;
      back.current.v += 1.15 * s;
      roll.current.v += 0.32 * s * (Math.random() * 2 - 1);
      shake.current = Math.min(1.6, shake.current + 0.45 * s);
      r.barrel = Math.min(1, 0.4 + 0.3 * s);

      const muzzle = muzzleRef?.current;
      if (muzzle) {
        muzzle.getWorldPosition(_p);
        muzzle.getWorldDirection(_d);
        dust.emit({
          origin: _w.copy(_p),
          dir: _up,
          count: Math.round(10 * s),
          speed: 1.2,
          spread: 0.9,
          lift: 2.2,
          size: 1.0,
          life: 1.2,
        });
        const groundY = wheelContact(vehicle, 0, 0, _w).y;
        dust.emit({
          origin: _w.set(_p.x + _d.x * 2, groundY + 0.05, _p.z + _d.z * 2),
          dir: _d,
          count: Math.round(8 * s),
          speed: 3.5,
          spread: 1.4,
          lift: 1.0,
          size: 1.3,
          life: 1.0,
        });
      }
      for (const { z } of frame.axles) {
        for (const side of [-1, 1]) {
          if (!wheelActive(z, side)) continue;
          dust.emit({
            origin: wheelContact(vehicle, side, z, _p),
            dir: _up,
            count: 2,
            speed: 0.4,
            spread: 1.0,
            lift: 0.6,
            size: 0.7,
            life: 0.7,
          });
        }
      }
    }

    step(pitch.current, 180, 11, dt);
    step(back.current, 260, 16, dt);
    step(roll.current, 220, 12, dt);
    shake.current *= Math.exp(-12 * dt);
    if (r) r.barrel *= Math.exp(-14 * dt);

    if (destructionActive) {
      destruction.current = Math.min(
        DESTRUCTION_DURATION,
        destruction.current + dt,
      );
      const t = destruction.current / DESTRUCTION_DURATION;
      const settle = 1 - Math.pow(1 - t, 3);
      const wobble = 1 - t;
      const pose = wreckProfile ?? fallbackPose;
      const hopPhase = Math.min(1, t * 2.1);
      const hopY = Math.sin(hopPhase * Math.PI) * pose.blastHop;
      const bounce =
        t > 0.55 ? Math.sin((t - 0.55) * Math.PI * 5) * 0.045 * wobble : 0;

      const targetRx =
        Math.sin(t * Math.PI * 3.0 + pose.phase) * 0.14 * wobble +
        settle * pose.pitch;
      const targetRy =
        settle * pose.yaw + Math.sin(t * Math.PI * 2.2) * 0.08 * wobble;
      const targetRz =
        Math.cos(t * Math.PI * 2.6 + pose.phase) * 0.16 * wobble +
        settle * pose.roll;
      const targetX = pose.driftX * settle;
      const targetY = pose.offsetY * settle + hopY + bounce;
      const targetZ = pose.driftZ * settle;

      const wg = wreckGroupRef?.current;
      if (pose.rollWholeChassis && wg) {
        // Rollover / turtle flip rotates the whole chassis + axles together
        wg.rotation.set(targetRx, targetRy, targetRz);
        wg.position.set(targetX, targetY, targetZ);
        body.rotation.set(0, 0, 0);
        body.position.set(0, 0, 0);
      } else {
        if (wg) {
          wg.rotation.set(0, 0, 0);
          wg.position.set(0, 0, 0);
        }
        body.rotation.set(targetRx, targetRy, targetRz);
        body.position.set(targetX, targetY, targetZ);
      }

      // Variation-specific bed weapon aftermath (popped onto sand vs slumped crooked)
      if (wreckProfile && weaponRoot && mountSocketPosition) {
        if (wreckProfile.weaponMode === "detached") {
          const wt = Math.min(1, t * 1.35);
          const wEase = 1 - Math.pow(1 - wt, 2.4);
          const arcY = Math.sin(wt * Math.PI) * 2.15;
          const [ox, oy, oz] = wreckProfile.weaponDetachOffset;
          const [rx, ry, rz] = wreckProfile.weaponDetachRotation;
          weaponRoot.position.set(
            mountSocketPosition[0] + ox * wEase,
            mountSocketPosition[1] + oy * wEase + arcY,
            mountSocketPosition[2] + oz * wEase,
          );
          weaponRoot.rotation.set(rx * wEase, ry * wEase, rz * wEase);
        } else if (wreckProfile.weaponMode === "crooked") {
          if (turretYaw) {
            turretYaw.rotation.y = THREE.MathUtils.lerp(
              turretYaw.rotation.y,
              wreckProfile.crookedTurretYaw,
              Math.min(1, dt * 3.5),
            );
          }
          if (turretPitch) {
            turretPitch.rotation.x = THREE.MathUtils.lerp(
              turretPitch.rotation.x,
              wreckProfile.crookedTurretPitch,
              Math.min(1, dt * 3.5),
            );
          }
        }
      }
      return;
    }

    const j = shake.current * 0.018;
    body.rotation.set(
      -pitch.current.x + (Math.random() - 0.5) * j,
      (Math.random() - 0.5) * j * 0.6,
      roll.current.x + (Math.random() - 0.5) * j,
    );
    body.position.set(0, (Math.random() - 0.5) * j * 0.4, -back.current.x);

    const motion = motionRef?.current;
    const speed = motion?.speed ?? 0;
    const wheelStates = motion?.wheels;
    const rearSlip = wheelStates
      ? Math.max(
          Math.abs(wheelStates[2].lateralSlip),
          Math.abs(wheelStates[3].lateralSlip),
        )
      : 0;
    const drifting = rearSlip > 2.2;
    const dustDrive = Math.abs(speed) + (drifting ? rearSlip * 1.4 : 0);
    if (dustDrive > 2) {
      trail.current += dustDrive * dt * 0.8;
      while (trail.current >= 1) {
        trail.current -= 1;
        _d.set(0, 0, 1).transformDirection(vehicle.matrixWorld);
        _d.multiplyScalar(-Math.sign(speed || 1));
        for (const side of [-1, 1]) {
          const rear = frame.axles.find((a) => !a.steers) ?? frame.axles[0];
          if (!wheelActive(rear.z, side)) continue;
          // Skip airborne rear wheels when driven by raycast suspension
          if (wheelStates) {
            const rearWheel = side > 0 ? wheelStates[2] : wheelStates[3];
            if (!rearWheel.grounded) continue;
          }
          dust.emit({
            origin: wheelContact(vehicle, side, rear.z, _p),
            dir: _d,
            count: drifting ? 2 : 1,
            speed: Math.min(dustDrive * 0.25, drifting ? 4.2 : 3),
            spread: drifting ? 0.95 : 0.6,
            lift: drifting ? 1.15 : 0.8,
            size: drifting ? 1.15 : 0.9,
            life: drifting ? 1.3 : 1.1,
          });
        }
      }
    }
  });
}
