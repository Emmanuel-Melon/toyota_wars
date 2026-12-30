// lib/movement/operations/flee.ts
import {
  IDLE_DRIVE,
  type MovementHandler,
  type MovementOrders,
} from "../movement.types";

const FLEE_PROJECTION_DIST = 140;
const BOUND_CLAMP_MARGIN = 18;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export const handleFlee: MovementHandler<typeof MovementOrders.Flee> = (
  order,
  ctx,
) => {
  const { state, world, steering, scratch } = ctx;
  const throttle = order.speed ?? 1;

  // Compute average enemy threat center and project 140m directly opposite
  let avgX = 0;
  let avgZ = 0;
  let count = 0;
  for (let i = 0; i < order.threats.length; i += 1) {
    const t = order.threats[i];
    avgX += t.position.x;
    avgZ += t.position.z;
    count += 1;
  }

  let awayX: number;
  let awayZ: number;
  if (count > 0) {
    avgX /= count;
    avgZ /= count;
    const dx = state.position.x - avgX;
    const dz = state.position.z - avgZ;
    const len = Math.hypot(dx, dz);
    if (len > 1e-3) {
      awayX = dx / len;
      awayZ = dz / len;
    } else {
      awayX = Math.sin(state.heading);
      awayZ = Math.cos(state.heading);
    }
  } else {
    awayX = Math.sin(state.heading);
    awayZ = Math.cos(state.heading);
  }

  const limit = Math.max(10, world.bound - BOUND_CLAMP_MARGIN);
  scratch.set(
    clamp(state.position.x + awayX * FLEE_PROJECTION_DIST, -limit, limit),
    state.position.y,
    clamp(state.position.z + awayZ * FLEE_PROJECTION_DIST, -limit, limit),
  );

  // Elevate hostile vehicle danger weight so fleeing allies curve cleanly around enemies
  ctx.hostileDangerBoost = 1.65;
  const cmd = steering.steerToward(scratch, ctx, throttle, 4);
  if (cmd === IDLE_DRIVE) return IDLE_DRIVE;
  return cmd;
};
