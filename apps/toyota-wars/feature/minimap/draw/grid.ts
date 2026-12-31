import type { DrawContext } from "../minimap.types";
import { TAU } from "../colors";

const WORLD_GRID_STEP_METERS = 60;

/**
 * Draws world-anchored tactical grid lines (scrolling smoothly as the player
 * drives across open sand) plus subtle concentric radar range rings.
 */
export function drawGrid({ ctx, size, state, projection }: DrawContext): void {
  const half = size * 0.5;
  const { scale, toX, toY } = projection;
  const { x: px, z: pz } = state.playerBody.position;
  const rangeMeters = half / Math.max(1e-4, scale);

  const minX = Math.floor((px - rangeMeters) / WORLD_GRID_STEP_METERS) * WORLD_GRID_STEP_METERS;
  const maxX = Math.ceil((px + rangeMeters) / WORLD_GRID_STEP_METERS) * WORLD_GRID_STEP_METERS;
  const minZ = Math.floor((pz - rangeMeters) / WORLD_GRID_STEP_METERS) * WORLD_GRID_STEP_METERS;
  const maxZ = Math.ceil((pz + rangeMeters) / WORLD_GRID_STEP_METERS) * WORLD_GRID_STEP_METERS;

  ctx.save();
  ctx.strokeStyle = "rgba(235, 228, 210, 0.085)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let wx = minX; wx <= maxX; wx += WORLD_GRID_STEP_METERS) {
    const sx = toX(wx);
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, size);
  }
  for (let wz = minZ; wz <= maxZ; wz += WORLD_GRID_STEP_METERS) {
    const sy = toY(wz);
    ctx.moveTo(0, sy);
    ctx.lineTo(size, sy);
  }
  ctx.stroke();

  // Concentric radar range rings (120m & 200m)
  ctx.strokeStyle = "rgba(235, 228, 210, 0.11)";
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.arc(half, half, half * 0.48, 0, TAU);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(half, half, half * 0.82, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}
