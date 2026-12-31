import * as THREE from "three";
import type { EnemyTarget } from "../core/combat.types";
import {
  distanceXZ,
  isTargetVisible,
  isWithinXZRange,
  readTargetPosition,
} from "./target.shared";

const targetCenter = new THREE.Vector3();

/** Acquire enemies inside a ±55° frontal cone (110° total forward arc). */
const FRONTAL_ACQUIRE_COS = Math.cos((55 * Math.PI) / 180);
/** Keep tracking an already-locked enemy up to ±70° before releasing lock. */
const FRONTAL_MAINTAIN_COS = Math.cos((70 * Math.PI) / 180);
/** Strong preference for targets dead ahead of the vehicle's nose. */
const FRONTAL_ALIGNMENT_WEIGHT = 140;
/** Stickiness bonus so the turret doesn't whip off an active frontal target. */
const CURRENT_TARGET_STICKINESS = 110;

export function selectAimTarget(
  vehiclePosition: THREE.Vector3,
  targets: readonly EnemyTarget[],
  designatedTargetId: string | null,
  maxRange: number,
  vehicleHeading?: number,
  currentTargetId: string | null = null,
): EnemyTarget | null {
  if (designatedTargetId) {
    const designated = targets.find((t) => t.id === designatedTargetId);
    if (designated) {
      readTargetPosition(designated.position, targetCenter);
      if (
        isWithinXZRange(vehiclePosition, targetCenter, maxRange) &&
        isTargetVisible(vehiclePosition, targetCenter)
      ) {
        return designated;
      }
    }
  }

  const hasHeading =
    vehicleHeading !== undefined && Number.isFinite(vehicleHeading);
  const fwdX = hasHeading ? Math.sin(vehicleHeading) : 0;
  const fwdZ = hasHeading ? Math.cos(vehicleHeading) : 0;

  let bestTarget: EnemyTarget | null = null;
  let bestScore = -Infinity;

  for (const target of targets) {
    readTargetPosition(target.position, targetCenter);
    if (!isWithinXZRange(vehiclePosition, targetCenter, maxRange)) continue;
    if (!isTargetVisible(vehiclePosition, targetCenter)) continue;

    const distance = distanceXZ(vehiclePosition, targetCenter);
    const isCurrent = currentTargetId !== null && target.id === currentTargetId;

    let alignmentBonus = 0;
    if (hasHeading && distance > 1e-4) {
      const dx = targetCenter.x - vehiclePosition.x;
      const dz = targetCenter.z - vehiclePosition.z;
      const dot = (dx * fwdX + dz * fwdZ) / distance;
      const minDot = isCurrent ? FRONTAL_MAINTAIN_COS : FRONTAL_ACQUIRE_COS;
      if (dot < minDot) continue;
      alignmentBonus = dot * FRONTAL_ALIGNMENT_WEIGHT;
    }

    const threat = (target as { threatLevel?: number }).threatLevel ?? 1;
    const stickyBonus = isCurrent ? CURRENT_TARGET_STICKINESS : 0;
    const score = threat * 1000 - distance + alignmentBonus + stickyBonus;

    if (score > bestScore) {
      bestScore = score;
      bestTarget = target;
    }
  }

  return bestTarget;
}
