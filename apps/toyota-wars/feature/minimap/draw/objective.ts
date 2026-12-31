import type { DrawContext } from "../minimap.types";
import { OBJECTIVE_COLOR, TAU } from "../colors";

export function drawObjective({
  ctx,
  state,
  projection,
  size,
  time,
}: DrawContext): void {
  const target = state.objective?.targetPoint;
  if (!target) return;

  const { toX, toY, scale } = projection;
  const half = size * 0.5;
  const rimRadius = half - 11;
  const x = toX(target.x);
  const y = toY(target.z);
  const dx = x - half;
  const dy = y - half;
  const dist = Math.hypot(dx, dy);
  const pulse = 1 + Math.sin(time / 420) * 0.08;

  ctx.save();
  if (dist <= rimRadius) {
    const radius = Math.max(5.5, (state.objective?.radius ?? 0) * scale);
    ctx.fillStyle = "rgba(240, 168, 70, 0.18)";
    ctx.beginPath();
    ctx.arc(x, y, radius * pulse, 0, TAU);
    ctx.fill();

    ctx.strokeStyle = OBJECTIVE_COLOR;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, radius * pulse, 0, TAU);
    ctx.stroke();

    // Diamond objective center pip matching Objectives HUD
    ctx.fillStyle = OBJECTIVE_COLOR;
    ctx.beginPath();
    ctx.moveTo(x, y - 3.6);
    ctx.lineTo(x + 3.6, y);
    ctx.lineTo(x, y + 3.6);
    ctx.lineTo(x - 3.6, y);
    ctx.closePath();
    ctx.fill();
  } else if (dist > 1e-3) {
    // Clamp distant objective diamond pip to radar perimeter
    const cx = half + (dx / dist) * rimRadius;
    const cy = half + (dy / dist) * rimRadius;
    ctx.shadowColor = OBJECTIVE_COLOR;
    ctx.shadowBlur = 5;
    ctx.fillStyle = OBJECTIVE_COLOR;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 3.8);
    ctx.lineTo(cx + 3.8, cy);
    ctx.lineTo(cx, cy + 3.8);
    ctx.lineTo(cx - 3.8, cy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
