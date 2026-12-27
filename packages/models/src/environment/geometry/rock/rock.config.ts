// packages/models/src/environment/geometry/rock/rock.config.ts
export const ROCK_CONFIG = {
  variants: 8,
  baseY: -0.45,
  icoDetail: 5,
  seed: {
    multiplier: 9973,
    offset: 17,
    noiseOffsetScale: 100,
  },
  scale: {
    xMin: 0.9,
    xSpan: 0.5,
    yMin: 0.65,
    ySpan: 0.45,
    zMin: 0.9,
    zSpan: 0.5,
  },
  planes: {
    minCount: 4,
    extraCount: 4,
    minDistance: 0.5,
    distanceSpan: 0.3,
    pushback: 0.92,
  },
  noise: {
    macroFreq: 0.9,
    macroOctaves: 2,
    macroAmp: 0.5,
    detailFreq: 3.2,
    detailOctaves: 3,
    detailAmp: 0.08,
    ridgeFreq: 5,
    ridgeAmp: 0.05,
    ledgeFreq: 11,
    ledgeWarp: 4,
    ledgeAmp: 0.025,
    floorClampBlend: 0.05,
  },
  colors: {
    dark: "#5a4a38",
    base: "#8c7556",
    sand: "#c9ae82",
    bandFreq: 9,
    bandWarp: 2.5,
    bandBase: 0.35,
    bandSpan: 0.65,
    sandThreshold: 0.35,
    sandBlend: 0.5,
    detailBase: 0.82,
    detailScale: 0.5,
    aoBase: 0.7,
    aoSpan: 0.3,
    aoHeight: 0.35,
  },
} as const;

export const ROCK_VARIANTS = ROCK_CONFIG.variants;
export const ROCK_BASE_Y = ROCK_CONFIG.baseY;