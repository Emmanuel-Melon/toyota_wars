// apps/toyota-wars/lib/movement/context-steering.ts
import * as THREE from "three";
import { closestObstacleSurface, type ObstacleSurface } from "@toyota/combat";
import {
  IDLE_DRIVE,
  type DriveCommand,
  type MovementContext,
  type SteeringSolver,
} from "./movement.types";
import { MOVEMENT_CONFIG } from "./movement.config";
import { shortestAngleDiff, wrapAngle } from "./movement.math";

const NUM_DIRS = 12;
const DIR_STEP = (Math.PI * 2) / NUM_DIRS;
const DIR_X = new Float32Array(NUM_DIRS);
const DIR_Z = new Float32Array(NUM_DIRS);

for (let i = 0; i < NUM_DIRS; i += 1) {
  const angle = i * DIR_STEP;
  DIR_X[i] = Math.sin(angle);
  DIR_Z[i] = Math.cos(angle);
}

const OBSTACLE_EVAL_RANGE = 36;
const OBSTACLE_MARGIN = 2.5;
const VEHICLE_EVAL_RANGE = 48;
const VEHICLE_PREDICT_SEC = 1.2;
const VEHICLE_PERSONAL_BUBBLE = 11;
const BOUNDARY_MARGIN = 16;

// Turning-radius 3-point reverse guard constants
const REVERSE_DURATION_SEC = 1.2;
const REVERSE_COOLDOWN_SEC = 2.4;
const REVERSE_THROTTLE = -0.4;
const TIGHT_PARK_DIST = 10;
const FRONT_ARC_COS = 0.5; // cos(60°) -> 120° front cone

const SCRATCH_SURFACE: ObstacleSurface = {
  x: 0,
  z: 0,
  normalX: 0,
  normalZ: 0,
  distance: 0,
};

/**
 * 12-direction local Context Steering with:
 * - Pre-allocated Float32Array(12) interest/danger maps (zero per-frame GC)
 * - 2D circle checks against static obstacles (zero Raycaster calls)
 * - 1.2s predictive vehicle avoidance with 11m personal bubble
 * - Turning-radius guard with 1.2s 3-point reverse maneuver to stop endless circling
 */
export class ContextSteeringSolver implements SteeringSolver {
  private readonly interest = new Float32Array(NUM_DIRS);
  private readonly danger = new Float32Array(NUM_DIRS);
  private readonly scores = new Float32Array(NUM_DIRS);

  private reverseTimer = 0;
  private reverseCooldown = 0;
  private reverseSteer = 0;

  private readonly cmdScratch: DriveCommand = {
    throttle: 0,
    desiredHeading: null,
    steer: 0,
  };

  steerToward(
    point: Readonly<THREE.Vector3>,
    ctx: MovementContext,
    throttle: number,
    stopDistance: number,
    allowTightPark = false,
  ): DriveCommand {
    const { state, world, dt } = ctx;
    const dx = point.x - state.position.x;
    const dz = point.z - state.position.z;
    const dist = Math.hypot(dx, dz);

    if (this.reverseCooldown > 0) {
      this.reverseCooldown = Math.max(0, this.reverseCooldown - dt);
    }

    if (dist <= stopDistance || dist < 1e-4) {
      this.reverseTimer = 0;
      return IDLE_DRIVE;
    }

    const toTargetX = dx / dist;
    const toTargetZ = dz / dist;
    const fwdX = Math.sin(state.heading);
    const fwdZ = Math.cos(state.heading);
    const forwardDot = fwdX * toTargetX + fwdZ * toTargetZ;

    // 1. Continue active 3-point reverse maneuver if running
    if (this.reverseTimer > 0) {
      this.reverseTimer = Math.max(0, this.reverseTimer - dt);
      // Exit early once the target swings back inside the front cone
      if (forwardDot > 0.72) {
        this.reverseTimer = 0;
      } else {
        this.cmdScratch.throttle = REVERSE_THROTTLE;
        this.cmdScratch.desiredHeading = null;
        this.cmdScratch.steer = this.reverseSteer;
        return this.cmdScratch;
      }
    }

    // 2. Turning-Radius Guard: prevent endless circling when target sits inside turning circle
    const effectiveTurnRate = Math.max(0.6, MOVEMENT_CONFIG.body.maxTurnRate * 0.75);
    const minTurnRadius = Math.max(
      7.5,
      Math.max(Math.abs(state.speed), MOVEMENT_CONFIG.body.minForwardSpeed * 0.65) /
        effectiveTurnRate,
    );

    if (forwardDot < FRONT_ARC_COS && dist < minTurnRadius * 1.5) {
      if (allowTightPark && dist < TIGHT_PARK_DIST) {
        ctx.parking.parked = true;
        return IDLE_DRIVE;
      }
      if (this.reverseCooldown <= 0) {
        // Invert steer relative to target side so backing up swings nose toward target
        const cross = fwdX * toTargetZ - fwdZ * toTargetX;
        this.reverseSteer = cross >= 0 ? -0.9 : 0.9;
        this.reverseTimer = REVERSE_DURATION_SEC;
        this.reverseCooldown = REVERSE_COOLDOWN_SEC;
        this.cmdScratch.throttle = REVERSE_THROTTLE;
        this.cmdScratch.desiredHeading = null;
        this.cmdScratch.steer = this.reverseSteer;
        return this.cmdScratch;
      }
    }

    // 3. Build 12-direction Interest & Danger maps
    const interest = this.interest;
    const danger = this.danger;
    const scores = this.scores;

    for (let i = 0; i < NUM_DIRS; i += 1) {
      const rx = DIR_X[i];
      const rz = DIR_Z[i];
      const alignTarget = rx * toTargetX + rz * toTargetZ;
      const alignFwd = rx * fwdX + rz * fwdZ;
      interest[i] = Math.max(0, alignTarget) + Math.max(0, alignFwd) * 0.08;
      danger[i] = 0;
    }

    // 3a. Static obstacles (rocks, trees, structures) via 2D surface proximity
    const px = state.position.x;
    const pz = state.position.z;
    const obstacles = world.obstacles;
    for (let o = 0; o < obstacles.length; o += 1) {
      const ob = obstacles[o];
      const odx = ob.position.x - px;
      const odz = ob.position.z - pz;
      const roughDistSq = odx * odx + odz * odz;
      if (roughDistSq > OBSTACLE_EVAL_RANGE * OBSTACLE_EVAL_RANGE) continue;

      closestObstacleSurface(ob, px, pz, SCRATCH_SURFACE);
      const clearance = SCRATCH_SURFACE.distance;
      const influence = OBSTACLE_MARGIN + 7.5;
      if (clearance >= influence) continue;

      const weight = Math.min(1, Math.max(0, (influence - clearance) / influence));
      const toObX = -SCRATCH_SURFACE.normalX;
      const toObZ = -SCRATCH_SURFACE.normalZ;

      for (let i = 0; i < NUM_DIRS; i += 1) {
        const dot = DIR_X[i] * toObX + DIR_Z[i] * toObZ;
        if (dot > 0) {
          const d = dot * dot * weight * 1.15;
          if (d > danger[i]) danger[i] = Math.min(1, d);
        }
      }
    }

    // 3b. Predictive 2D vehicle & wreck avoidance (1.2s projection, ~11m bubble)
    const vehicles = world.vehicles;
    const hostileBoost = ctx.hostileDangerBoost;
    if (vehicles) {
      for (let v = 0; v < vehicles.length; v += 1) {
        const other = vehicles[v];
        const curDx = other.x - px;
        const curDz = other.z - pz;
        const curDistSq = curDx * curDx + curDz * curDz;
        if (curDistSq > VEHICLE_EVAL_RANGE * VEHICLE_EVAL_RANGE) continue;

        const bubble = Math.max(VEHICLE_PERSONAL_BUBBLE, other.radius + 7.5);
        const weightMul = other.isHostile ? hostileBoost : 1.0;

        // Current position separation
        const curDist = Math.sqrt(curDistSq);
        if (curDist > 1e-3 && curDist < bubble) {
          const w = ((bubble - curDist) / bubble) * 1.1 * weightMul;
          const inv = 1 / curDist;
          const nx = curDx * inv;
          const nz = curDz * inv;
          for (let i = 0; i < NUM_DIRS; i += 1) {
            const dot = DIR_X[i] * nx + DIR_Z[i] * nz;
            if (dot > 0) {
              const d = dot * dot * w;
              if (d > danger[i]) danger[i] = Math.min(1, d);
            }
          }
        }

        // 1.2s predicted position avoidance so allies yield before paths cross
        const predDx = other.x + other.vx * VEHICLE_PREDICT_SEC - px;
        const predDz = other.z + other.vz * VEHICLE_PREDICT_SEC - pz;
        const predDist = Math.hypot(predDx, predDz);
        const predBubble = bubble * 1.15;
        if (predDist > 1e-3 && predDist < predBubble) {
          const w = ((predBubble - predDist) / predBubble) * 0.95 * weightMul;
          const inv = 1 / predDist;
          const nx = predDx * inv;
          const nz = predDz * inv;
          for (let i = 0; i < NUM_DIRS; i += 1) {
            const dot = DIR_X[i] * nx + DIR_Z[i] * nz;
            if (dot > 0) {
              const d = dot * dot * w;
              if (d > danger[i]) danger[i] = Math.min(1, d);
            }
          }
        }
      }
    }

    // 3c. Arena boundary avoidance
    const limit = world.bound - BOUNDARY_MARGIN;
    if (world.bound > 0 && (Math.abs(px) > limit || Math.abs(pz) > limit)) {
      for (let i = 0; i < NUM_DIRS; i += 1) {
        const nextX = px + DIR_X[i] * 16;
        const nextZ = pz + DIR_Z[i] * 16;
        if (Math.abs(nextX) > world.bound - 4 || Math.abs(nextZ) > world.bound - 4) {
          danger[i] = Math.min(1, Math.max(danger[i], 0.95));
        }
      }
    }

    // 4. Combine interest & danger, select best direction + smooth neighbor interpolation
    let bestIdx = 0;
    let bestScore = -1;
    for (let i = 0; i < NUM_DIRS; i += 1) {
      const s = interest[i] * (1 - danger[i]);
      scores[i] = s;
      if (s > bestScore) {
        bestScore = s;
        bestIdx = i;
      }
    }

    // Fallback if every forward ray is blocked: steer toward least-dangerous direction
    if (bestScore <= 0.01) {
      let safestIdx = 0;
      let lowestDanger = Infinity;
      for (let i = 0; i < NUM_DIRS; i += 1) {
        if (danger[i] < lowestDanger) {
          lowestDanger = danger[i];
          safestIdx = i;
        }
      }
      bestIdx = safestIdx;
    }

    const leftIdx = (bestIdx + NUM_DIRS - 1) % NUM_DIRS;
    const rightIdx = (bestIdx + 1) % NUM_DIRS;
    const wCenter = Math.max(0.05, scores[bestIdx]);
    const wLeft = Math.max(0, scores[leftIdx]) * 0.55;
    const wRight = Math.max(0, scores[rightIdx]) * 0.55;

    const blendX =
      DIR_X[bestIdx] * wCenter + DIR_X[leftIdx] * wLeft + DIR_X[rightIdx] * wRight;
    const blendZ =
      DIR_Z[bestIdx] * wCenter + DIR_Z[leftIdx] * wLeft + DIR_Z[rightIdx] * wRight;

    const desiredHeading =
      blendX * blendX + blendZ * blendZ > 1e-6
        ? wrapAngle(Math.atan2(blendX, blendZ))
        : wrapAngle(Math.atan2(toTargetX, toTargetZ));

    // Gently reduce throttle on sharp turns so trucks corner cleanly without wide drift
    const turnError = Math.abs(shortestAngleDiff(state.heading, desiredHeading));
    const cornerScale = turnError > 1.1 ? 0.55 : turnError > 0.6 ? 0.78 : 1.0;

    this.cmdScratch.throttle = throttle * cornerScale;
    this.cmdScratch.desiredHeading = desiredHeading;
    this.cmdScratch.steer = 0;
    return this.cmdScratch;
  }
}
