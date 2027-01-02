// lib/movement/operations/face.ts
import { distanceXZ, headingTo, shortestAngleDiff } from "../movement.math";
import {
  BRAKE_DRIVE,
  type DriveCommand,
  type MovementHandler,
  type MovementOrders,
} from "../movement.types";

/**
 * Wheeled technicals mount 360° rotating bed turrets and cannot spin their
 * chassis in place at zero speed. Hold brakes inside a comfortable ±48° frontal
 * turret/vision arc (settling at ±26°), and execute a natural low-speed rolling
 * forward or reverse turn only when a target flanks outside that arc.
 */
const FACE_EXIT_PARK_RAD = (48 * Math.PI) / 180;
const FACE_ENTER_PARK_RAD = (26 * Math.PI) / 180;
const FACE_REVERSE_ARC_RAD = (105 * Math.PI) / 180;

const reverseCmdScratch: DriveCommand = {
  throttle: 0,
  desiredHeading: null,
  steer: 0,
  targetSpeed: null,
  brake: false,
};

export const handleFace: MovementHandler<typeof MovementOrders.Face> = (
  order,
  ctx,
) => {
  const { state, parking } = ctx;
  if (distanceXZ(state.position, order.point) < 1e-3) {
    parking.faceTurning = false;
    return BRAKE_DRIVE;
  }

  const targetHeading = headingTo(state.position, order.point);
  const diff = shortestAngleDiff(state.heading, targetHeading);
  const absDiff = Math.abs(diff);

  if (parking.faceTurning) {
    if (absDiff <= FACE_ENTER_PARK_RAD) {
      parking.faceTurning = false;
      return BRAKE_DRIVE;
    }
  } else if (absDiff <= FACE_EXIT_PARK_RAD) {
    return BRAKE_DRIVE;
  } else {
    parking.faceTurning = true;
  }

  // Target is behind the truck (>105°): execute a crisp reverse J-turn so
  // backing up swings the front nose directly toward the threat.
  if (absDiff > FACE_REVERSE_ARC_RAD) {
    reverseCmdScratch.throttle = -0.36;
    reverseCmdScratch.desiredHeading = targetHeading;
    reverseCmdScratch.steer = 0;
    reverseCmdScratch.targetSpeed = null;
    reverseCmdScratch.brake = false;
    return reverseCmdScratch;
  }

  // Target is off the bow/beam (26°–105°): roll into a smooth obstacle-aware turn
  return ctx.steering.steerToward(order.point, ctx, 0.32, 4, true);
};
