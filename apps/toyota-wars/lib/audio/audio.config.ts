// lib/audio/audio.config.ts
export const SPATIAL_AUDIO_CONFIG = {
  panningModel: "equalpower",
  distanceModel: "inverse",
  /** Meters — sounds at or inside this range play at full volume. */
  refDistance: 20,
  /** Meters — sounds beyond this range are effectively silent. */
  maxDistance: 400,
  rolloffFactor: 1.5,
} as const;
