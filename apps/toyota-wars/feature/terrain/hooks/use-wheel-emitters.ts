// feature/terrain/hooks/use-wheel-emitters.ts
import { useCallback, useRef } from "react";
import { Environment, Vehicle } from "@toyota/models";

export type VehicleBodyLike = {
  position: { x: number; y: number; z: number };
  heading: number;
  speed: number;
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
  const strength =
    absSpeed < 1.5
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
    entry.x = body.position.x + wheel.x * cos + wheel.z * sin;
    entry.z = body.position.z - wheel.x * sin + wheel.z * cos;
    entry.speed = absSpeed;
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
