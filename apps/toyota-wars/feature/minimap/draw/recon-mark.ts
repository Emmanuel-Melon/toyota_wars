import type { DrawContext } from "../minimap.types";
import { RECON_MARK_COLOR, TAU } from "../colors";

/**
 * Draws all active recon marks. Marks within radar range render as pulsing
 * luminous amber diamond reticles (matching ReconMarkTracker); marks beyond
 * radar range clamp cleanly to the radar rim as outward directional chevrons.
 */
export function drawReconMark({
  ctx,
  state,
  projection,
  size,
  time,
}: DrawContext): void {
  if (state.reconMarks.length === 0) return;

  const { toX, toY } = projection;
  const half = size * 0.5;
  const rimRadius = half - 11;
  const pulse = 1 + Math.sin(time / 260) * 0.14;

  ctx.save();
  for (let i = 0; i < state.reconMarks.length; i += 1) {
    const mark = state.reconMarks[i];
    const x = toX(mark.x);
    const y = toY(mark.z);
    const dx = x - half;
    const dy = y - half;
    const dist = Math.hypot(dx, dy);

    if (dist <= rimRadius) {
      // Inside radar: glowing amber diamond reticle + crosshair ticks
      ctx.save();
      ctx.shadowColor = RECON_MARK_COLOR;
      ctx.shadowBlur = 6;

      ctx.strokeStyle = RECON_MARK_COLOR;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(x, y, 6.2 * pulse, 0, TAU);
      ctx.stroke();

      const d = 4.2;
      ctx.beginPath();
      ctx.moveTo(x, y - d);
      ctx.lineTo(x + d, y);
      ctx.lineTo(x, y + d);
      ctx.lineTo(x - d, y);
      ctx.closePath();
      ctx.fillStyle = "rgba(251, 191, 36, 0.25)";
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = RECON_MARK_COLOR;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, TAU);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = "rgba(251, 191, 36, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - 9, y);
      ctx.lineTo(x - 5.5, y);
      ctx.moveTo(x + 5.5, y);
      ctx.lineTo(x + 9, y);
      ctx.moveTo(x, y - 9);
      ctx.lineTo(x, y - 5.5);
      ctx.moveTo(x, y + 5.5);
      ctx.lineTo(x, y + 9);
      ctx.stroke();
      ctx.restore();
    } else if (dist > 1e-3) {
      // Beyond radar range: clamp directional chevron onto the radar rim
      const angle = Math.atan2(dy, dx);
      const cx = half + (dx / dist) * rimRadius;
      const cy = half + (dy / dist) * rimRadius;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.shadowColor = RECON_MARK_COLOR;
      ctx.shadowBlur = 6;
      ctx.fillStyle = RECON_MARK_COLOR;
      ctx.beginPath();
      ctx.moveTo(5.5 * pulse, 0);
      ctx.lineTo(-3.5, -4);
      ctx.lineTo(-1.8, 0);
      ctx.lineTo(-3.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}
