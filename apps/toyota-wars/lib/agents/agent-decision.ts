import * as THREE from "three";
import type {
  AgentDecision,
  AgentLeader,
  AgentThreat,
  AgentVec3,
  AgentWeaponOrder,
} from "@toyota/agents";
import {
  MovementOrders,
  type MovementOrder,
  type TankDecision,
  type TankLeader,
  type TankThreat,
} from "@/lib/movement/movement.types";
import type { WeaponOrder } from "@toyota/combat";

function toVector3(point: AgentVec3): THREE.Vector3 {
  return new THREE.Vector3(point.x, point.y, point.z);
}

function toThreat(threat: AgentThreat): TankThreat {
  return {
    ...threat,
    position: toVector3(threat.position),
  };
}

function toLeader(leader: AgentLeader): TankLeader {
  return {
    ...leader,
    position: toVector3(leader.position),
  };
}

function toMovementOrder(order: AgentDecision["movement"]): MovementOrder {
  switch (order.type) {
    case MovementOrders.Idle:
      return { type: MovementOrders.Idle };
    case MovementOrders.Face:
      return { type: MovementOrders.Face, point: toVector3(order.point) };
    case MovementOrders.MoveTo:
      return {
        type: MovementOrders.MoveTo,
        point: toVector3(order.point),
        speed: order.speed,
        stopDistance: order.stopDistance,
        slowRadius: order.slowRadius,
      };
    case MovementOrders.Follow:
      return {
        type: MovementOrders.Follow,
        leader: toLeader(order.leader),
        offset: order.offset,
        arriveRadius: order.arriveRadius,
        slowRadius: order.slowRadius,
      };
    case MovementOrders.Flee:
      return {
        type: MovementOrders.Flee,
        threats: order.threats.map(toThreat),
        speed: order.speed,
      };
  }
}

function toWeaponOrder(order: AgentWeaponOrder): WeaponOrder {
  if (order.type === "hold") return { type: "hold" };
  return {
    type: "fireAt",
    point: toVector3(order.point),
    requireAlignment: order.requireAlignment,
  };
}

export function mapAgentDecision(decision: AgentDecision): TankDecision {
  return {
    movement: toMovementOrder(decision.movement),
    weapon: toWeaponOrder(decision.weapon),
  };
}

const IDLE_ORDER: MovementOrder = { type: MovementOrders.Idle };
const HOLD_ORDER: WeaponOrder = { type: "hold" };

export type DecisionMappingScratch = {
  movePoint: THREE.Vector3;
  facePoint: THREE.Vector3;
  leaderPos: THREE.Vector3;
  weaponPoint: THREE.Vector3;
  threats: Array<TankThreat & { position: THREE.Vector3 }>;
  activeThreats: TankThreat[];
  moveTo: Extract<MovementOrder, { type: typeof MovementOrders.MoveTo }> & {
    point: THREE.Vector3;
  };
  face: Extract<MovementOrder, { type: typeof MovementOrders.Face }> & {
    point: THREE.Vector3;
  };
  follow: Extract<MovementOrder, { type: typeof MovementOrders.Follow }> & {
    leader: TankLeader & { position: THREE.Vector3 };
  };
  flee: Extract<MovementOrder, { type: typeof MovementOrders.Flee }> & {
    threats: TankThreat[];
  };
  fireAt: Extract<WeaponOrder, { type: "fireAt" }> & {
    point: THREE.Vector3;
  };
};

export function createDecisionMappingScratch(): DecisionMappingScratch {
  const movePoint = new THREE.Vector3();
  const facePoint = new THREE.Vector3();
  const leaderPos = new THREE.Vector3();
  const weaponPoint = new THREE.Vector3();
  const activeThreats: TankThreat[] = [];
  return {
    movePoint,
    facePoint,
    leaderPos,
    weaponPoint,
    threats: [],
    activeThreats,
    moveTo: {
      type: MovementOrders.MoveTo,
      point: movePoint,
      speed: undefined,
      stopDistance: undefined,
      slowRadius: undefined,
    },
    face: {
      type: MovementOrders.Face,
      point: facePoint,
    },
    follow: {
      type: MovementOrders.Follow,
      leader: { position: leaderPos, heading: 0, speed: undefined },
      offset: [0, 0],
      arriveRadius: undefined,
      slowRadius: undefined,
    },
    flee: {
      type: MovementOrders.Flee,
      threats: activeThreats,
      speed: undefined,
    },
    fireAt: {
      type: "fireAt",
      point: weaponPoint,
      requireAlignment: undefined,
    },
  };
}

export function mapAgentDecisionInto(
  decision: AgentDecision,
  out: TankDecision,
  scratch: DecisionMappingScratch,
): TankDecision {
  const movement = decision.movement;
  switch (movement.type) {
    case MovementOrders.Idle:
      out.movement = IDLE_ORDER;
      break;
    case MovementOrders.Face:
      scratch.facePoint.set(
        movement.point.x,
        movement.point.y,
        movement.point.z,
      );
      out.movement = scratch.face;
      break;
    case MovementOrders.MoveTo:
      scratch.movePoint.set(
        movement.point.x,
        movement.point.y,
        movement.point.z,
      );
      scratch.moveTo.speed = movement.speed;
      scratch.moveTo.stopDistance = movement.stopDistance;
      scratch.moveTo.slowRadius = movement.slowRadius;
      out.movement = scratch.moveTo;
      break;
    case MovementOrders.Follow:
      scratch.leaderPos.set(
        movement.leader.position.x,
        movement.leader.position.y,
        movement.leader.position.z,
      );
      scratch.follow.leader.heading = movement.leader.heading;
      scratch.follow.leader.speed = movement.leader.speed;
      scratch.follow.offset = movement.offset;
      scratch.follow.arriveRadius = movement.arriveRadius;
      scratch.follow.slowRadius = movement.slowRadius;
      out.movement = scratch.follow;
      break;
    case MovementOrders.Flee: {
      scratch.activeThreats.length = 0;
      for (let i = 0; i < movement.threats.length; i += 1) {
        const src = movement.threats[i];
        let dst = scratch.threats[i];
        if (!dst) {
          dst = { position: new THREE.Vector3(), radius: src.radius };
          scratch.threats[i] = dst;
        }
        dst.position.set(src.position.x, src.position.y, src.position.z);
        dst.radius = src.radius;
        dst.destructible = src.destructible;
        scratch.activeThreats.push(dst);
      }
      scratch.flee.speed = movement.speed;
      out.movement = scratch.flee;
      break;
    }
  }

  const weapon = decision.weapon;
  if (weapon.type === "hold") {
    out.weapon = HOLD_ORDER;
  } else {
    scratch.weaponPoint.set(weapon.point.x, weapon.point.y, weapon.point.z);
    scratch.fireAt.requireAlignment = weapon.requireAlignment;
    out.weapon = scratch.fireAt;
  }
  return out;
}
