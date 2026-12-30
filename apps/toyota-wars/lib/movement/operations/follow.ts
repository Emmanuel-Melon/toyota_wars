// lib/movement/operations/follow.ts
import { MOVEMENT_CONFIG } from "../movement.config";
import { distanceXZ, offsetFromHeading } from "../movement.math";
import {
  IDLE_DRIVE,
  type MovementHandler,
  type MovementOrders,
} from "../movement.types";

const PARK_ENTER_DIST = 6;
const PARK_ENTER_LEADER_SPEED = 1.5;
const PARK_EXIT_DIST = 14;
const PARK_EXIT_LEADER_SPEED = 3.0;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const handleFollow: MovementHandler<typeof MovementOrders.Follow> = (
  order,
  ctx,
) => {
  const { state, parking, scratch } = ctx;
  const [right, forward] = order.offset;

  const target = offsetFromHeading(
    order.leader.position,
    order.leader.heading,
    right,
    forward,
    scratch,
  );

  const distToSlot = distanceXZ(target, state.position);
  const leaderSpeed = Math.abs(order.leader.speed ?? 0);

  // Two-state PARKED hysteresis deadband prevents start-stop jittering and orbiting
  if (parking.parked) {
    if (distToSlot > PARK_EXIT_DIST || leaderSpeed > PARK_EXIT_LEADER_SPEED) {
      parking.parked = false;
    } else {
      return IDLE_DRIVE;
    }
  } else if (
    distToSlot < PARK_ENTER_DIST &&
    leaderSpeed < PARK_ENTER_LEADER_SPEED
  ) {
    parking.parked = true;
    return IDLE_DRIVE;
  }

  // Proportional speed matching while moving:
  // allies match player pace smoothly and brake in sync when slowing down.
  const targetSpeed = leaderSpeed + clamp((distToSlot - 4) * 0.6, -8, 12);
  if (targetSpeed <= 0.6 && distToSlot < PARK_ENTER_DIST + 2) {
    return IDLE_DRIVE;
  }

  const maxSpeed = Math.max(1, MOVEMENT_CONFIG.body.maxSpeed);
  const throttle =
    targetSpeed <= 0.4 ? 0 : clamp(targetSpeed / maxSpeed, 0.14, 1.0);
  const allowTightPark = leaderSpeed < PARK_ENTER_LEADER_SPEED;

  return ctx.steering.steerToward(
    target,
    ctx,
    throttle,
    PARK_ENTER_DIST * 0.65,
    allowTightPark,
  );
};
