import { getMissionUnitPositions } from "@toyota/missions";
import type { DrawContext } from "../minimap.types";
import { ALLY_COLOR, ENEMY_COLOR, TAU } from "../colors";

export function drawUnits({ ctx, state, projection, size }: DrawContext): void {
  const { toX, toY } = projection;
  const half = size * 0.5;
  const rimRadius = half - 10;
  const positions = getMissionUnitPositions();

  const resolve = (id: string, fallback: readonly number[]) => {
    const live = positions.get(id);
    return live ? { x: live.x, z: live.z } : { x: fallback[0], z: fallback[2] };
  };

  ctx.save();
  if (state.enemiesVisible) {
    for (const enemy of state.enemies) {
      if ((state.health[enemy.id] ?? 0) <= 0) continue;
      const p = resolve(enemy.id, enemy.position);
      const x = toX(p.x);
      const y = toY(p.z);
      if (Math.hypot(x - half, y - half) > rimRadius + 2) continue;

      ctx.fillStyle = ENEMY_COLOR;
      ctx.strokeStyle = "rgba(18, 12, 10, 0.85)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 3, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
  }

  for (const ally of state.allyTargets) {
    if ((state.health[ally.id] ?? 0) <= 0) continue;
    const p = resolve(ally.id, ally.position);
    const x = toX(p.x);
    const y = toY(p.z);
    const dx = x - half;
    const dy = y - half;
    const dist = Math.hypot(dx, dy);

    if (dist <= rimRadius) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = ALLY_COLOR;
      ctx.strokeStyle = "rgba(12, 18, 20, 0.85)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(x, y, 2.8, 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else if (dist > 1e-3) {
      // Soft edge indicator for allies beyond 240m radar range
      const cx = half + (dx / dist) * rimRadius;
      const cy = half + (dy / dist) * rimRadius;
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = ALLY_COLOR;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}
