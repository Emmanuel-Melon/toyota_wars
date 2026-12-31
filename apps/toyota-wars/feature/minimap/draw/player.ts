import type { DrawContext } from "../minimap.types";

const CONE_HALF_ANGLE = (28 * Math.PI) / 180;

/**
 * Draws a subtle forward heading/vision cone radiating from the player's
 * centered position; the crisp SVG <PlayerArrowIcon /> renders directly on top.
 */
export function drawPlayer({ ctx, state, projection }: DrawContext): void {
  const { toX, toY } = projection;
  const { position, heading } = state.playerBody;
  const cx = toX(position.x);
  const cy = toY(position.z);

  // World heading: +X = sin(heading), +Z = cos(heading)
  // Canvas angle from +X axis: atan2(cos(heading), sin(heading)) = PI/2 - heading
  const canvasAngle = Math.PI * 0.5 - heading;
  const coneRadius = projection.size * 0.28;

  ctx.save();
  const grad = ctx.createRadialGradient(cx, cy, 2, cx, cy, coneRadius);
  grad.addColorStop(0, "rgba(245, 240, 227, 0.28)");
  grad.addColorStop(0.65, "rgba(240, 168, 70, 0.1)");
  grad.addColorStop(1, "rgba(240, 168, 70, 0)");

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(
    cx,
    cy,
    coneRadius,
    canvasAngle - CONE_HALF_ANGLE,
    canvasAngle + CONE_HALF_ANGLE,
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
