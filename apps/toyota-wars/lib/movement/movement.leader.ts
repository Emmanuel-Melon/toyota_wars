// apps/toyota-wars/lib/movement/movement.leader.ts
import * as THREE from "three";
import { shortestAngleDiff, wrapAngle } from "./movement.math";

const HEADING_UPDATE_MIN_SPEED = 1.8;
const ANCHOR_FREEZE_MAX_SPEED = 1.0;
const HEADING_SMOOTH_RATE = 3.8;

/**
 * Tracks a smoothed formation anchor for a squad leader.
 *
 * Prevents whip-around: never rigidly snaps formation slots to the player's
 * instantaneous yaw. Low-pass filters `heading` when leader speed > 1.8 m/s,
 * and freezes the world-space anchor while the leader is stopped (<= 1.0 m/s).
 */
export class LeaderTracker {
  heading: number;
  readonly anchorPosition = new THREE.Vector3();
  speed = 0;
  hasMoved = false;
  private readonly lastPos = new THREE.Vector3();
  private hasLast = false;
  private frozen = false;

  constructor(initialHeading: number) {
    this.heading = initialHeading;
  }

  update(
    pos: Readonly<THREE.Vector3>,
    dt: number,
    explicitHeading?: number,
    explicitSpeed?: number,
  ): void {
    let measuredSpeed = explicitSpeed;
    if (measuredSpeed === undefined) {
      if (this.hasLast && dt > 1e-4) {
        const dx = pos.x - this.lastPos.x;
        const dz = pos.z - this.lastPos.z;
        measuredSpeed = Math.hypot(dx, dz) / dt;
      } else {
        measuredSpeed = 0;
      }
    }
    this.speed = Math.abs(measuredSpeed);
    if (this.speed > ANCHOR_FREEZE_MAX_SPEED) {
      this.hasMoved = true;
    }

    if (!this.hasLast) {
      this.anchorPosition.copy(pos);
      if (explicitHeading !== undefined) {
        this.heading = wrapAngle(explicitHeading);
      }
      this.lastPos.copy(pos);
      this.hasLast = true;
      this.frozen = this.speed <= ANCHOR_FREEZE_MAX_SPEED;
      return;
    }

    if (this.speed <= ANCHOR_FREEZE_MAX_SPEED) {
      // Freeze formation anchor in world space until the leader accelerates again.
      this.frozen = true;
    } else if (this.speed > HEADING_UPDATE_MIN_SPEED) {
      this.frozen = false;
      let targetHeading = explicitHeading;
      if (targetHeading === undefined) {
        const dx = pos.x - this.lastPos.x;
        const dz = pos.z - this.lastPos.z;
        if (dx * dx + dz * dz > 1e-4) {
          targetHeading = Math.atan2(dx, dz);
        }
      }
      if (targetHeading !== undefined) {
        const diff = shortestAngleDiff(this.heading, targetHeading);
        const alpha = 1 - Math.exp(-HEADING_SMOOTH_RATE * Math.max(0, dt));
        this.heading = wrapAngle(this.heading + diff * alpha);
      }
      this.anchorPosition.copy(pos);
    } else if (
      !this.frozen ||
      pos.distanceToSquared(this.anchorPosition) > 100
    ) {
      // Intermediate band (1.0 - 1.8 m/s): track position smoothly without whipping heading.
      this.frozen = false;
      this.anchorPosition.copy(pos);
    }

    this.lastPos.copy(pos);
  }
}
