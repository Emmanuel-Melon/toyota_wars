import type { DrawContext } from "../minimap.types";
import { RECON_MARK_COLOR, TAU } from "../colors";

export function drawReconMark({
  ctx,
  state,
  projection,
  time,
}: DrawContext): void {
  const mark = state.reconMarks[0];
  if (!mark) return;
  const { toX, toY } = projection;
  const x = toX(mark.x);
  const y = toY(mark.z);
  const pulse = 1 + Math.sin(time / 280) * 0.12;

  ctx.strokeStyle = RECON_MARK_COLOR;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(x, y, 5.5 * pulse, 0, TAU);
  ctx.stroke();

  ctx.fillStyle = RECON_MARK_COLOR;
  ctx.beginPath();
  ctx.arc(x, y, 2.2, 0, TAU);
  ctx.fill();

  ctx.strokeStyle = "rgba(255, 209, 102, 0.35)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 7, y);
  ctx.lineTo(x + 7, y);
  ctx.moveTo(x, y - 7);
  ctx.lineTo(x, y + 7);
  ctx.stroke();
}
