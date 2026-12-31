import type { Projection } from "./minimap.types";

/** Tactical radar radius in meters (diameter = 480m across the minimap). */
export const RADAR_RANGE_METERS = 240;

/** Square world-cache projection: world [-bound, +bound] -> [0, worldCanvasSize]. */
export function createProjection(bound: number, size: number): Projection {
  const scale = size / (bound * 2);
  return {
    size,
    scale,
    toX: (x) => (x + bound) * scale,
    toY: (z) => (z + bound) * scale,
  };
}

/**
 * Player-centered tactical radar projection: keeps the player dead-center so
 * roads, grid lines, obstacles, units, and recon marks stream smoothly as the
 * vehicle moves across the desert.
 */
export function createPlayerCenteredProjection(
  centerX: number,
  centerZ: number,
  size: number,
  rangeMeters = RADAR_RANGE_METERS,
): Projection {
  const half = size * 0.5;
  const scale = half / rangeMeters;
  return {
    size,
    scale,
    toX: (x) => half + (x - centerX) * scale,
    toY: (z) => half + (z - centerZ) * scale,
  };
}
