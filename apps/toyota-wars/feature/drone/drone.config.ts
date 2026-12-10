

export const DRONE_CAMERA_CONFIG = {
  offset: [0, 30, -12] as [number, number, number],
  lookAhead: 4,
  lookHeight: 0,
  fov: 62,
  terrainClearance: 3,
} as const;

export const DRONE_ROAM_CONFIG = {
  initialAltitude: 80,
  minAltitude: 30,
  maxAltitude: 800,
  moveSpeed: 200,
  altitudeSpeed: 120,
  edgeMargin: 16,
  lookAhead: 120,
  lookHeight: 1,
  fov: 68,
} as const;

export const DRONE_SIGNAL_CONFIG = {
  activeThreshold: 0.02,
  lostThreshold: 0.85,
  /** Enemy units whose vehicle model matches jam the drone feed. */
  jammerModelIds: ["radar"] as const,
  /** Meters — jamming reaches full strength at the jammer and fades to 0 at this range. */
  jammerRadius: 160,
  /** Spatial jam recompute rate (Hz). */
  updateHz: 10,
} as const;
