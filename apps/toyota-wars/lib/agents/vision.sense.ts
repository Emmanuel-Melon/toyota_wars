import { hasLineOfSight, isSmokeOccluded } from "@toyota/combat";
import type * as THREE from "three";
import type { Obstacle } from "@/lib/movement/movement.types";
import type { VisionProfile } from "./vision.config";

export type ObservationInput = {
  origin: Readonly<THREE.Vector3>;
  heading: number;
  targetPosition: Readonly<THREE.Vector3>;
  profile: VisionProfile;
  obstacles: readonly Obstacle[];
};

export function canObserveTarget({
  origin,
  heading,
  targetPosition,
  profile,
  obstacles,
}: ObservationInput): boolean {
  const dx = targetPosition.x - origin.x;
  const dz = targetPosition.z - origin.z;
  const distanceSq = dx * dx + dz * dz;
  if (distanceSq > profile.range * profile.range) return false;

  const distance = Math.sqrt(distanceSq);
  if (distance > profile.closeRange) {
    const forwardX = Math.sin(heading);
    const forwardZ = Math.cos(heading);
    const alignment =
      (dx * forwardX + dz * forwardZ) / Math.max(distance, 1e-6);
    if (alignment < Math.cos(profile.halfFovRad)) return false;
  }

  if (isSmokeOccluded(origin, targetPosition)) return false;
  return hasLineOfSight(origin, targetPosition, obstacles);
}
