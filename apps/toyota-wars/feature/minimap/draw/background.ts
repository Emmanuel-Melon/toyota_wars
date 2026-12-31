import type { DrawContext } from "../minimap.types";

export function drawBackground({ ctx, size }: DrawContext): void {
  ctx.clearRect(0, 0, size, size);
  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 4, half, half, half);
  grad.addColorStop(0, "rgba(24, 29, 21, 0.72)");
  grad.addColorStop(0.75, "rgba(18, 22, 16, 0.8)");
  grad.addColorStop(1, "rgba(12, 15, 11, 0.88)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
}
