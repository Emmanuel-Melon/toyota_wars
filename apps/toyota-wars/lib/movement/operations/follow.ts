// lib/movement/operations/follow.ts
import * as THREE from "three";
import { MOVEMENT_CONFIG } from "../movement.config";
import { distanceXZ, offsetFromHeading } from "../movement.math";
import {
  BRAKE_DRIVE,
  type DriveCommand,
  type MovementHandler,
  type MovementOrders,
} from "../movement.types";

const LEADER_STOPPED_SPEED = 0.8;
const STOP_IMMEDIATE_DIST = 35;
const STRAGGLER_PARK_DIST = 10;

const aimScratch = new THREE.Vector3();
const cmdOut: DriveCommand = {
  throttle: 0,
  desiredHeading: null,
  steer: 0,
  targetSpeed: null,
  brake: false,
};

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
  const leaderStopped = leaderSpeed < LEADER_STOPPED_SPEED;
  const maxSpeed = Math.max(1, MOVEMENT_CONFIG.body.maxSpeed);

  // 1. Player is stopped -> match halt immediately ("If I stop, they stop").
  // Before the player first moves (e.g. mission start / opening cutscene at base),
  // every ally holds station cleanly at its spawn without wandering into walls.
  if (leaderStopped) {
    if (
      order.leader.hasMoved === false ||
      parking.parked ||
      distToSlot < STOP_IMMEDIATE_DIST
    ) {
      parking.parked = true;
      return BRAKE_DRIVE;
    }

    // Far straggler (>35m away after player stopped): roll in gently then park.
    if (distToSlot <= STRAGGLER_PARK_DIST) {
      parking.parked = true;
      return BRAKE_DRIVE;
    }
    const approachSpeed = clamp((distToSlot - 4) * 0.75, 2.5, 14);
    const steered = ctx.steering.steerToward(
      target,
      ctx,
      clamp(approachSpeed / maxSpeed, 0.1, 1.0),
      STRAGGLER_PARK_DIST * 0.5,
      true,
    );
    if (steered.throttle === 0 && steered.desiredHeading === null && steered.steer === 0) {
      parking.parked = true;
      return BRAKE_DRIVE;
    }
    cmdOut.throttle = steered.throttle;
    cmdOut.desiredHeading = steered.desiredHeading;
    cmdOut.steer = steered.steer;
    cmdOut.targetSpeed = steered.throttle < 0 ? null : approachSpeed;
    cmdOut.brake = false;
    return cmdOut;
  }

  // 2. Player is moving -> match player speed & movement along parallel escort lanes.
  parking.parked = false;

  const fwdX = Math.sin(order.leader.heading);
  const fwdZ = Math.cos(order.leader.heading);
  const dx = target.x - state.position.x;
  const dz = target.z - state.position.z;
  const alongError = dx * fwdX + dz * fwdZ;

  // Catch up crisply when behind slot (+alongError) so flankers pull 2m ahead;
  // ease off smoothly when too far ahead (-alongError) so they lock to the player.
  let desiredSpeed: number;
  if (alongError >= -1.0) {
    const catchup = Math.max(alongError * 1.4, distToSlot * 0.45);
    desiredSpeed = leaderSpeed + clamp(catchup, 0, 14);
  } else {
    desiredSpeed = Math.max(0, leaderSpeed + clamp(alongError * 1.8, -leaderSpeed, 0));
  }
  desiredSpeed = clamp(desiredSpeed, 0, maxSpeed);

  if (desiredSpeed <= 0.35) {
    return BRAKE_DRIVE;
  }

  // Project a velocity-lead aim point ahead of the slot along the player's heading
  // so flankers drive steadily parallel to the player instead of jittering around
  // a 1-2m target point.
  const lead =
    distToSlot < 12 && alongError < 8
      ? clamp(leaderSpeed * 0.6, 6, 16)
      : clamp(leaderSpeed * 0.25, 2, 6);
  aimScratch.set(target.x + fwdX * lead, target.y, target.z + fwdZ * lead);

  const steered = ctx.steering.steerToward(
    aimScratch,
    ctx,
    clamp(desiredSpeed / maxSpeed, 0.08, 1.0),
    0.5,
    false,
  );
  if (steered.throttle === 0 && steered.desiredHeading === null && steered.steer === 0) {
    return BRAKE_DRIVE;
  }

  cmdOut.throttle = steered.throttle;
  cmdOut.desiredHeading = steered.desiredHeading;
  cmdOut.steer = steered.steer;
  // Preserve 3-point reverse throttle if Context Steering triggered a reverse guard.
  cmdOut.targetSpeed = steered.throttle < 0 ? null : desiredSpeed;
  cmdOut.brake = false;
  return cmdOut;
};
