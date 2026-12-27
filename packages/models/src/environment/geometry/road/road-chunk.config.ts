// packages/models/src/environment/geometry/road/road-chunk.config.ts
export const ROAD_CHUNK_CONFIG = {
  surfaceLift: 0.03,
  targetLateralStep: 2,
  minLateralSegments: 2,
  baseLongitudinalSubdivisions: 4,
  maxTurnSubdivisions: 16,
  lengthSubdivisionStep: 6,
  tangentScale: {
    maxChordRatio: 0.55,
    minChordRatio: 0.35,
    widthFactor: 0.75,
  },
  turnRadius: {
    minAngle: 1e-4,
    minSpan: 1e-4,
    minHalfWidthFactor: 0.35,
    curvatureScale: 0.9,
  },
  indexBuffer: {
    uint16Limit: 65535,
  },
} as const;