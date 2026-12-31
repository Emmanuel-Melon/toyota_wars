import * as THREE from "three";
import type { AgentContext, AgentPorts, AgentVec3 } from "@toyota/agents";
import { MOVEMENT_CONFIG } from "@/lib/movement/movement.config";
import {
  MovementOrders,
  type MovementOrder,
  type Obstacle,
  type TankLeader,
} from "@/lib/movement/movement.types";
import {
  findFiringRepositionPoint,
  type RepositionRequest,
} from "@/lib/tactics/tactics.reposition";

const waypoint = new THREE.Vector3();
const IDLE: MovementOrder = { type: MovementOrders.Idle };

function toVector3(point: AgentVec3): THREE.Vector3 {
  return new THREE.Vector3(point.x, point.y, point.z);
}

function resolveFormationMovement(
  ctx: AgentContext,
  arriveRadius: number = MOVEMENT_CONFIG.follow.arriveRadius,
  slowRadius: number = MOVEMENT_CONFIG.follow.slowRadius,
): MovementOrder {
  const leader = ctx.leader as TankLeader | null;
  if (!leader) {
    ctx.formationState.standby = false;
    return IDLE;
  }

  // Always delegate to Follow so `handleFollow` owns speed-matching, active
  // braking when the player stops, and parking hysteresis in one place.
  ctx.formationState.standby = false;
  return {
    type: MovementOrders.Follow,
    leader,
    offset: ctx.formationOffset,
    arriveRadius,
    slowRadius,
  };
}

export const agentPorts: AgentPorts = {
  resolveFormationMovement(context: AgentContext, arriveRadius, slowRadius) {
    return resolveFormationMovement(context, arriveRadius, slowRadius);
  },
  findFiringRepositionPoint(request) {
    const appRequest: RepositionRequest = {
      ...request,
      origin: toVector3(request.origin),
      target: toVector3(request.target),
      blockingObstacle: request.blockingObstacle as Obstacle | null,
      obstacles: request.obstacles as Obstacle[],
    };
    const found = findFiringRepositionPoint(appRequest, waypoint);
    if (!found) return null;
    return { x: waypoint.x, y: waypoint.y, z: waypoint.z };
  },
};
