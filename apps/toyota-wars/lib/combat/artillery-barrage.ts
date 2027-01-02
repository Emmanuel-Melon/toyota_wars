// apps/toyota-wars/lib/combat/artillery-barrage.ts
import * as THREE from "three";
import type { TerrainSampler } from "@/lib/map/map.terrain";

/**
 * Tuning for enemy Type 63 anti-camp artillery barrages targeting stationary
 * or lingering players, with telegraphed ground impact warning circles.
 */
export const ARTILLERY_BARRAGE_CONFIG = {
  /** Radius (meters) defining the player's local camp/dwell zone. */
  campRadius: 18,
  /** Seconds spent inside the camp zone before enemy Type 63 calls a barrage. */
  dwellTriggerSec: 3.2,
  /** How quickly dwell timer decays when the player relocates outside campRadius. */
  dwellDecayRate: 2.5,
  /** Minimum cooldown (seconds) after a salvo completes (~2-3 barrages/min max). */
  barrageCooldownSec: 20,
  /** Hard rolling-minute cap so barrages never exceed 2-3 per minute. */
  maxBarragesPerMinute: 3,
  /** Consecutive rockets fired per anti-camp salvo. */
  minShells: 4,
  maxShells: 5,
  /** Time between consecutive shell impacts (matches real Type 63 0.62s ripple cadence). */
  rippleIntervalSec: 0.62,
  /** Warning lead time (seconds) before the first shell hits so the player can dodge. */
  firstImpactLeadSec: 2.8,
  /** Ground warning circle radius (meters — compact, readable dodge zones). */
  warningRadius: 8.5,
  /** Scatter ring for follow-up rockets around the player's dwell anchor (meters). */
  scatterMinRadius: 12.5,
  scatterMaxRadius: 24.0,
  /** Minimum center-to-center distance between circles so landing zones stay spaced out. */
  minCircleSpacing: 14.5,
  /** Maximum simultaneous active warning/strike slots. */
  maxSlots: 12,
} as const;

export type PlayerDwellTracker = {
  initialized: boolean;
  anchorX: number;
  anchorZ: number;
  dwellSeconds: number;
};

export type ArtilleryStrikeSlot = {
  active: boolean;
  x: number;
  y: number;
  z: number;
  radius: number;
  createdAt: number;
  fireAt: number;
  impactAt: number;
  fired: boolean;
  shooterId: string;
  barrel: number;
};

export function createPlayerDwellTracker(): PlayerDwellTracker {
  return {
    initialized: false,
    anchorX: 0,
    anchorZ: 0,
    dwellSeconds: 0,
  };
}

export function resetPlayerDwellTracker(tracker: PlayerDwellTracker): void {
  tracker.initialized = false;
  tracker.anchorX = 0;
  tracker.anchorZ = 0;
  tracker.dwellSeconds = 0;
}

/**
 * Tracks whether the player is stationed or circling inside the same local area.
 * Returns `true` once `dwellSeconds` reaches `ARTILLERY_BARRAGE_CONFIG.dwellTriggerSec`.
 */
export function updatePlayerDwellTracker(
  tracker: PlayerDwellTracker,
  playerX: number,
  playerZ: number,
  delta: number,
): boolean {
  if (!tracker.initialized) {
    tracker.initialized = true;
    tracker.anchorX = playerX;
    tracker.anchorZ = playerZ;
    tracker.dwellSeconds = 0;
    return false;
  }

  const dx = playerX - tracker.anchorX;
  const dz = playerZ - tracker.anchorZ;
  const campRadius = ARTILLERY_BARRAGE_CONFIG.campRadius;

  if (dx * dx + dz * dz <= campRadius * campRadius) {
    tracker.dwellSeconds += delta;
  } else {
    // Player relocated outside the dwell zone: move anchor and decay camp timer
    tracker.anchorX = playerX;
    tracker.anchorZ = playerZ;
    tracker.dwellSeconds = Math.max(
      0,
      tracker.dwellSeconds - delta * ARTILLERY_BARRAGE_CONFIG.dwellDecayRate,
    );
  }

  return tracker.dwellSeconds >= ARTILLERY_BARRAGE_CONFIG.dwellTriggerSec;
}

export function createArtilleryStrikePool(
  count = ARTILLERY_BARRAGE_CONFIG.maxSlots,
): ArtilleryStrikeSlot[] {
  return Array.from({ length: count }, () => ({
    active: false,
    x: 0,
    y: 0,
    z: 0,
    radius: ARTILLERY_BARRAGE_CONFIG.warningRadius,
    createdAt: 0,
    fireAt: 0,
    impactAt: 0,
    fired: false,
    shooterId: "",
    barrel: 0,
  }));
}

/**
 * Schedules a multi-rocket Type 63 ripple barrage around the player's dwell zone.
 * Shell #1 targets near the player's exact spot; follow-up shells blanket the
 * surrounding area along evenly jittered bearings so the player must actively dodge.
 * Returns the timestamp of the final scheduled impact.
 */
export function scheduleType63Barrage(params: {
  slots: ArtilleryStrikeSlot[];
  shooterId: string;
  shooterPos: Readonly<THREE.Vector3>;
  centerX: number;
  centerZ: number;
  rocketSpeed: number;
  nowSec: number;
  bound: number;
  terrain: TerrainSampler;
  startBarrel: number;
}): { scheduledCount: number; finalImpactAt: number } {
  const {
    slots,
    shooterId,
    shooterPos,
    centerX,
    centerZ,
    rocketSpeed,
    nowSec,
    bound,
    terrain,
    startBarrel,
  } = params;

  const cfg = ARTILLERY_BARRAGE_CONFIG;
  const shellCount =
    cfg.minShells +
    Math.floor(Math.random() * (cfg.maxShells - cfg.minShells + 1));
  const maxCoord = Math.max(20, bound - 12);
  const baseAngle = Math.random() * Math.PI * 2;
  const safeSpeed = Math.max(100, rocketSpeed);

  let scheduled = 0;
  let finalImpactAt = nowSec;
  const placedX: number[] = [];
  const placedZ: number[] = [];
  const minSpacingSq = cfg.minCircleSpacing * cfg.minCircleSpacing;

  for (let i = 0; i < shellCount; i += 1) {
    const slot = slots.find((s) => !s.active);
    if (!slot) break;

    let tx = centerX;
    let tz = centerZ;
    if (i === 0) {
      // First shell drops right on the player's camp spot (tiny 0..2.5m jitter)
      const jitterR = Math.random() * 2.5;
      const jitterA = Math.random() * Math.PI * 2;
      tx = THREE.MathUtils.clamp(
        centerX + Math.cos(jitterA) * jitterR,
        -maxCoord,
        maxCoord,
      );
      tz = THREE.MathUtils.clamp(
        centerZ + Math.sin(jitterA) * jitterR,
        -maxCoord,
        maxCoord,
      );
    } else {
      // Subsequent shells fan around the zone with guaranteed spacing between circles
      const baseSector =
        baseAngle + ((i - 1) / Math.max(1, shellCount - 1)) * Math.PI * 2;
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const angle = baseSector + (Math.random() - 0.5) * 0.7;
        const radius =
          cfg.scatterMinRadius +
          Math.random() * (cfg.scatterMaxRadius - cfg.scatterMinRadius);
        const cx = THREE.MathUtils.clamp(
          centerX + Math.cos(angle) * radius,
          -maxCoord,
          maxCoord,
        );
        const cz = THREE.MathUtils.clamp(
          centerZ + Math.sin(angle) * radius,
          -maxCoord,
          maxCoord,
        );
        let spaced = true;
        for (let p = 0; p < placedX.length; p += 1) {
          const dx = cx - placedX[p];
          const dz = cz - placedZ[p];
          if (dx * dx + dz * dz < minSpacingSq) {
            spaced = false;
            break;
          }
        }
        tx = cx;
        tz = cz;
        if (spaced) break;
      }
    }

    placedX.push(tx);
    placedZ.push(tz);
    const ty = terrain.getHeight(tx, tz);

    const dist = Math.hypot(tx - shooterPos.x, tz - shooterPos.z);
    const flightTime = THREE.MathUtils.clamp(dist / safeSpeed, 0.12, 2.2);
    const impactAt = nowSec + cfg.firstImpactLeadSec + i * cfg.rippleIntervalSec;
    const fireAt = Math.max(nowSec + 0.05, impactAt - flightTime);

    slot.active = true;
    slot.x = tx;
    slot.y = ty;
    slot.z = tz;
    slot.radius = cfg.warningRadius;
    slot.createdAt = nowSec;
    slot.fireAt = fireAt;
    slot.impactAt = impactAt;
    slot.fired = false;
    slot.shooterId = shooterId;
    slot.barrel = (startBarrel + i) % 12;

    scheduled += 1;
    if (impactAt > finalImpactAt) finalImpactAt = impactAt;
  }

  return { scheduledCount: scheduled, finalImpactAt };
}
