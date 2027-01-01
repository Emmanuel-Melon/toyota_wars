// apps/toyota-wars/lib/vehicles/speed-sense.ts
import * as THREE from "three";

/**
 * Centralized tuning table for speed-sense visual and audio effects.
 * High-speed wind/FOV/shake effects only activate above `windStartKmh` (82 km/h)
 * and scale continuously and procedurally as speed increases (e.g. 85-90 vs 105 vs 125+ km/h).
 */
export const SPEED_SENSE_CONFIG = {
  /** Exponential smoothing rate for speed (s^-1). */
  smoothingRate: 6,
  /** Speed (km/h) where wind streaks, FOV widening, micro-shake & wind audio begin. */
  windStartKmh: 82,
  /** Speed (km/h) where high-speed effects reach 100% intensity. */
  windFullKmh: 132,
  /** Procedural curve exponent (>1 gives a gentle onset at 85-90 and strong ramp at 105+). */
  windCurvePower: 1.35,
  fov: {
    base: 60,
    max: 74,
  },
  windStreaks: {
    minCount: 6,
    count: 44,
    width: 0.03,
    length: 3.5,
    maxOpacity: 0.22,
    boxHalfWidth: 12,
    boxMinY: 1.0,
    boxMaxY: 6.0,
    boxMinZ: -6.0,
    boxMaxZ: 30.0,
    spawnMinZ: 18.0,
    speedMultiplier: 1.6,
    minLengthScale: 0.65,
    maxLengthScale: 1.8,
  },
  tireDust: {
    poolSize: 96,
    minSpeedRatio: 0.1,
    driftSlipThreshold: 2.0,
    minLife: 0.8,
    maxLife: 1.4,
    minSpawnRate: 8,
    maxSpawnRate: 34,
    startScale: 1.0,
    endScale: 3.5,
    startOpacity: 0.35,
  },
  microShake: {
    amplitude: 0.003,
    pitchFreq: 28,
    rollFreq: 35,
  },
  windAudio: {
    minFreq: 180,
    maxFreq: 920,
    minQ: 0.9,
    maxQ: 1.55,
    maxGain: 0.25,
  },
} as const;

export type SpeedSenseState = {
  /** Raw unsmoothed |forwardSpeed| / maxSpeed in [0, 1]. */
  rawRatio: number;
  /** Exponentially smoothed speed ratio in [0, 1] (used by tire dust). */
  speedRatio: number;
  /** Exponentially smoothed absolute speed in km/h. */
  smoothedSpeedKmh: number;
  /**
   * Procedural high-speed intensity in [0, 1]:
   * - 0.00 below 82 km/h (off)
   * - ~0.02-0.08 at 85-90 km/h (subtle whisper)
   * - ~0.35 at 105 km/h (noticeable rushing air & streaks)
   * - ~0.84-1.00 at 126-132+ km/h (full high-speed rush)
   */
  windFactor: number;
  /** Signed forward speed in m/s for directional streak velocity. */
  forwardSpeed: number;
};

export function createSpeedSenseState(): SpeedSenseState {
  return {
    rawRatio: 0,
    speedRatio: 0,
    smoothedSpeedKmh: 0,
    windFactor: 0,
    forwardSpeed: 0,
  };
}

export function resetSpeedSenseState(state: SpeedSenseState): void {
  state.rawRatio = 0;
  state.speedRatio = 0;
  state.smoothedSpeedKmh = 0;
  state.windFactor = 0;
  state.forwardSpeed = 0;
}

/**
 * Updates the shared speed-sense driver once per frame (zero allocations).
 */
export function updateSpeedSense(
  state: SpeedSenseState,
  forwardSpeed: number,
  maxSpeed: number,
  delta: number,
): void {
  const safeMax = Math.max(1, maxSpeed);
  const absSpeed = Math.abs(forwardSpeed);
  const rawRatio = THREE.MathUtils.clamp(absSpeed / safeMax, 0, 1);
  const rawKmh = absSpeed * 3.6;
  const alpha =
    delta > 0
      ? 1 - Math.exp(-SPEED_SENSE_CONFIG.smoothingRate * delta)
      : 0;

  state.rawRatio = rawRatio;
  state.speedRatio = THREE.MathUtils.lerp(state.speedRatio, rawRatio, alpha);
  state.smoothedSpeedKmh = THREE.MathUtils.lerp(
    state.smoothedSpeedKmh,
    rawKmh,
    alpha,
  );

  const span = Math.max(
    1,
    SPEED_SENSE_CONFIG.windFullKmh - SPEED_SENSE_CONFIG.windStartKmh,
  );
  const linearWind = THREE.MathUtils.clamp(
    (state.smoothedSpeedKmh - SPEED_SENSE_CONFIG.windStartKmh) / span,
    0,
    1,
  );
  state.windFactor =
    linearWind > 0
      ? Math.pow(linearWind, SPEED_SENSE_CONFIG.windCurvePower)
      : 0;
  state.forwardSpeed = forwardSpeed;
}
