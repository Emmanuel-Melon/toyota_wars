// feature/terrain/hooks/use-wheel-emitters.ts
import { useCallback, useRef } from "react";
import { Environment, Vehicle } from "@toyota/models";

export type WheelContactLike = {
  readonly grounded: boolean;
  readonly lateralSlip: number;
  readonly worldContact: { readonly x: number; readonly z: number };
};

export type VehicleBodyLike = {
  position: { x: number; y: number; z: number };
  heading: number;
  speed: number;
  wheels?: readonly [
    WheelContactLike,
    WheelContactLike,
    WheelContactLike,
    WheelContactLike,
  ];
};

export type VehicleWheelEmitter = Environment.WheelEmitter & {
  readonly vehicleId: string;
  readonly wheelId: string;
};

type MutableWheelEmitter = {
  vehicleId: string;
  wheelId: string;
  x: number;
  z: number;
  speed: number;
  dirX: number;
  dirZ: number;
  strength: number;
};

const { trackHalfWidth, axles } = Vehicle.WHEEL_VISUAL;

const WHEELS = [
  { id: "fl", x: -trackHalfWidth, z: axles[0].z },
  { id: "fr", x: +trackHalfWidth, z: axles[0].z },
  { id: "rl", x: -trackHalfWidth, z: axles[1].z },
  { id: "rr", x: +trackHalfWidth, z: axles[1].z },
] as const;

export const WHEEL_IDS = WHEELS.map((w) => w.id);

export function fillWheelEmitters(
  body: VehicleBodyLike,
  isOffRoad: (x: number, z: number) => boolean,
  out: VehicleWheelEmitter[],
  pool: MutableWheelEmitter[],
  vehicleId = "player",
): VehicleWheelEmitter[] {
  const speed = body.speed;
  const absSpeed = Math.abs(speed);
  const raycastWheels = body.wheels;

  let maxSlip = 0;
  if (raycastWheels) {
    for (let i = 0; i < 4; i += 1) {
      const s = Math.abs(raycastWheels[i].lateralSlip);
      if (s > maxSlip) maxSlip = s;
    }
  }

  const moving = absSpeed >= 1.5 || maxSlip >= 1.2;
  const strength = !moving
    ? 0
    : isOffRoad(body.position.x, body.position.z)
      ? 1
      : 0.12;
  out.length = 0;
  if (strength === 0) return out;

  const dir = Math.sign(speed) || 1;
  const sin = Math.sin(body.heading);
  const cos = Math.cos(body.heading);
  const dirX = sin * dir;
  const dirZ = cos * dir;

  for (let i = 0; i < WHEELS.length; i += 1) {
    const rw = raycastWheels?.[i];
    if (rw && !rw.grounded) continue;

    const wheel = WHEELS[i];
    let entry = pool[i];
    if (!entry) {
      entry = {
        vehicleId,
        wheelId: wheel.id,
        x: 0,
        z: 0,
        speed: 0,
        dirX: 0,
        dirZ: 0,
        strength: 0,
      };
      pool[i] = entry;
    }
    entry.vehicleId = vehicleId;
    entry.wheelId = wheel.id;
    if (rw) {
      entry.x = rw.worldContact.x;
      entry.z = rw.worldContact.z;
    } else {
      entry.x = body.position.x + wheel.x * cos + wheel.z * sin;
      entry.z = body.position.z - wheel.x * sin + wheel.z * cos;
    }
    entry.speed = Math.max(absSpeed, rw ? Math.abs(rw.lateralSlip) : 0);
    entry.dirX = dirX;
    entry.dirZ = dirZ;
    entry.strength = strength;
    out.push(entry);
  }
  return out;
}

export function createWheelEmitters(
  body: VehicleBodyLike,
  isOffRoad: (x: number, z: number) => boolean,
  vehicleId = "player",
): VehicleWheelEmitter[] {
  return fillWheelEmitters(body, isOffRoad, [], [], vehicleId);
}

export function useWheelEmitters(
  body: VehicleBodyLike,
  isOffRoad: (x: number, z: number) => boolean,
) {
  const outRef = useRef<VehicleWheelEmitter[]>([]);
  const poolRef = useRef<MutableWheelEmitter[]>([]);
  return useCallback(
    (): VehicleWheelEmitter[] =>
      fillWheelEmitters(body, isOffRoad, outRef.current, poolRef.current),
    [body, isOffRoad],
  );
}
