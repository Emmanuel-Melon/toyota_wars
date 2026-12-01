// feature/terrain/hooks/use-wheel-emitters.ts
import { useCallback } from "react";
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

const { trackHalfWidth, axles } = Vehicle.WHEEL_VISUAL;

const WHEELS = [
  { id: "fl", x: -trackHalfWidth, z: axles[0].z },
  { id: "fr", x: +trackHalfWidth, z: axles[0].z },
  { id: "rl", x: -trackHalfWidth, z: axles[1].z },
  { id: "rr", x: +trackHalfWidth, z: axles[1].z },
] as const;

export const WHEEL_IDS = WHEELS.map((w) => w.id);

export function createWheelEmitters(
  body: VehicleBodyLike,
  isOffRoad: (x: number, z: number) => boolean,
  vehicleId = "player",
): VehicleWheelEmitter[] {
  const speed = body.speed;
  const strength =
    Math.abs(speed) < 1.5
      ? 0
      : isOffRoad(body.position.x, body.position.z)
        ? 1
        : 0.12;
  if (strength === 0) return [];

  const dir = Math.sign(speed) || 1;
  const sin = Math.sin(body.heading);
  const cos = Math.cos(body.heading);
  const dirX = sin * dir;
  const dirZ = cos * dir;

  return WHEELS.map((wheel) => ({
    vehicleId,
    wheelId: wheel.id,
    x: body.position.x + wheel.x * cos + wheel.z * sin,
    z: body.position.z - wheel.x * sin + wheel.z * cos,
    speed: Math.abs(speed),
    dirX,
    dirZ,
    strength,
  }));
}

export function useWheelEmitters(
  body: VehicleBodyLike,
  isOffRoad: (x: number, z: number) => boolean,
) {
  return useCallback(
    (): VehicleWheelEmitter[] => createWheelEmitters(body, isOffRoad),
    [body, isOffRoad],
  );
}
