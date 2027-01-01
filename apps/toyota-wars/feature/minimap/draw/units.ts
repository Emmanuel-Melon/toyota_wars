import { getMissionUnitPositions } from "@toyota/missions";
import { coreSquadMemberForUnitId } from "@/lib/squad/player-squad";
import type { DrawContext } from "../minimap.types";
import { ALLY_COLOR, CORE_SQUAD_COLOR, ENEMY_COLOR, TAU } from "../colors";

function drawDiamond(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y - radius);
  ctx.lineTo(x + radius, y);
  ctx.lineTo(x, y + radius);
  ctx.lineTo(x - radius, y);
  ctx.closePath();
}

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

  // Partition allies so core squad crewmates render on top of regular allies
  // with distinct numbered gold diamond markers.
  const coreAllies: Array<{
    ally: (typeof state.allyTargets)[number];
    slot: number;
  }> = [];

  for (const ally of state.allyTargets) {
    if ((state.health[ally.id] ?? 0) <= 0) continue;
    const coreMember = coreSquadMemberForUnitId(ally.id);
    if (coreMember) {
      coreAllies.push({ ally, slot: coreMember.slot });
      continue;
    }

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
      ctx.arc(x, y, 2.6, 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else if (dist > 1e-3) {
      // Soft edge indicator for regular allies beyond radar range
      const cx = half + (dx / dist) * rimRadius;
      const cy = half + (dy / dist) * rimRadius;
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = ALLY_COLOR;
      ctx.beginPath();
      ctx.arc(cx, cy, 2.2, 0, TAU);
      ctx.fill();
    }
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 7.5px ui-monospace, SFMono-Regular, Menlo, monospace";

  for (const { ally, slot } of coreAllies) {
    const p = resolve(ally.id, ally.position);
    const x = toX(p.x);
    const y = toY(p.z);
    const dx = x - half;
    const dy = y - half;
    const dist = Math.hypot(dx, dy);

    if (dist <= rimRadius) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = CORE_SQUAD_COLOR;
      ctx.strokeStyle = "rgba(18, 16, 10, 0.92)";
      ctx.lineWidth = 1.3;
      drawDiamond(ctx, x, y, 5.4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#151710";
      ctx.fillText(String(slot), x, y + 0.5);
    } else if (dist > 1e-3) {
      // Distinct gold diamond edge marker for core squadmates beyond radar range
      const cx = half + (dx / dist) * rimRadius;
      const cy = half + (dy / dist) * rimRadius;
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = CORE_SQUAD_COLOR;
      ctx.strokeStyle = "rgba(18, 16, 10, 0.9)";
      ctx.lineWidth = 1;
      drawDiamond(ctx, cx, cy, 4);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}
