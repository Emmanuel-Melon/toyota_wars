// apps/toyota-wars/lib/vehicles/raycast-vehicle.config.ts
import * as THREE from "three";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import { MOVEMENT_CONFIG } from "@/lib/movement/movement.config";
import type { TankBodyConfig } from "@/lib/movement/movement.types";
import type { VehicleModelId, VehiclePlatform } from "./vehicle.types";
import { createPlayerBodyConfig } from "./vehicle.config";
import type {
  RaycastVehicleConfig,
  SuspensionRayHit,
  SuspensionRaycaster,
  WheelAnchorConfig,
} from "./raycast-vehicle.types";

const DEG2RAD = Math.PI / 180;

/**
 * Default 70-series Land Cruiser / Hilux wheel anchor footprint (world meters,
 * scaled to ~1.15x GLB dimensions). In Three.js +Z-forward / +Y-up coordinates,
 * +X is driver-left and -X is driver-right.
 */
const DEFAULT_4WD_WHEELS: readonly [
  WheelAnchorConfig,
  WheelAnchorConfig,
  WheelAnchorConfig,
  WheelAnchorConfig,
] = [
  {
    key: "FL",
    steers: true,
    driven: true,
    driveShare: 0.225,
    localX: 0.92,
    localZ: 1.56,
  },
  {
    key: "FR",
    steers: true,
    driven: true,
    driveShare: 0.225,
    localX: -0.92,
    localZ: 1.56,
  },
  {
    key: "RL",
    steers: false,
    driven: true,
    driveShare: 0.275,
    localX: 0.92,
    localZ: -1.48,
  },
  {
    key: "RR",
    steers: false,
    driven: true,
    driveShare: 0.275,
    localX: -0.92,
    localZ: -1.48,
  },
];

const MASS_BY_PLATFORM: Record<VehiclePlatform["id"], number> = {
  technical: 2150,
  armored: 2650,
  support: 2450,
};

const REAR_GRIP_BY_PLATFORM: Record<VehiclePlatform["id"], number> = {
  technical: 0.84, // agile sand-drifting Hilux
  armored: 0.9, // planted heavy Land Cruiser with controlled tail-out
  support: 0.88,
};

const MODEL_GLB_SCALE: Record<VehicleModelId, number> = {
  "land-cruiser": 1.15,
  hilux: 1.06,
  hiace: 1.15,
  radar: 1.15,
};

export function initialWheelRadiusForModel(model: VehicleModelId): number {
  return 0.395 * (MODEL_GLB_SCALE[model] ?? 1.15);
}

function createBodyMovementConfig(
  platform: VehiclePlatform,
  minMobility: number,
): TankBodyConfig {
  const base = MOVEMENT_CONFIG.body;
  const mobility = Math.max(platform.mobility, minMobility);
  return {
    ...base,
    fuel: { ...base.fuel },
    accelerationRampTime: 3,
    minForwardSpeed: base.minForwardSpeed * mobility,
    maxSpeed: base.maxSpeed * mobility,
    maxReverseSpeed: base.maxReverseSpeed * mobility,
    acceleration: base.acceleration * mobility,
    maxTurnRate: base.maxTurnRate * mobility,
  };
}

function buildRaycastVehicleConfig(
  platform: VehiclePlatform,
  movement: TankBodyConfig,
  mobility: number,
  wheelRadius: number,
): RaycastVehicleConfig {
  const mass = MASS_BY_PLATFORM[platform.id] ?? 2400;

  return {
    movement,
    mass,
    gravity: 13.5,
    chassisDimensions: [1.95, 1.55, 4.6],
    rollInertiaScale: 1.35,
    // Lower CoM ~0.38 m below chassis origin (sits ~0.40 m above sand) so mounted
    // bed weapons do not cause rollovers on sharp desert turns.
    comOffset: [0, -0.38, 0.06],
    suspensionRestLength: 0.56,
    targetStaticSag: 0.22,
    wheelRadius,
    dampingRatio: 0.68,
    antiRollRatio: 0.3,
    driveLayout: "4wd",
    launchAcceleration: 13.5 * mobility,
    brakingDeceleration: 24.0,
    rollingDrag: 0.35,
    aeroDrag: 0.0042,
    lateralStiffnessFront: 9.8,
    lateralStiffnessRear: 8.4,
    lateralGripFront: 1.1,
    lateralGripRear: REAR_GRIP_BY_PLATFORM[platform.id] ?? 0.88,
    highSpeedRearGripFactor: 0.84,
    maxSteerLowSpeedRad: 32 * DEG2RAD,
    maxSteerHighSpeedRad: 11 * DEG2RAD,
    steerTurnRate: 7.5,
    steerReturnRate: 10.5,
    angularDamping: 2.2,
    wheels: DEFAULT_4WD_WHEELS,
  };
}

export function createPlayerRaycastVehicleConfig(
  platform: VehiclePlatform,
  wheelRadius = 0.454,
): RaycastVehicleConfig {
  const movement = createPlayerBodyConfig(platform);
  const mobility = Math.max(platform.mobility, 0.75);
  return buildRaycastVehicleConfig(platform, movement, mobility, wheelRadius);
}

/**
 * Raycast vehicle configuration for AI allies & enemies.
 * Uses a 0.85 mobility floor so armored/support escort trucks always have
 * enough top-speed & launch headroom to hold formation alongside a player Hilux,
 * while preserving per-platform mass and sand-drift grip differences.
 */
export function createAiRaycastVehicleConfig(
  platform: VehiclePlatform,
  model: VehicleModelId,
): RaycastVehicleConfig {
  const mobility = Math.max(platform.mobility, 0.85);
  const movement = createBodyMovementConfig(platform, 0.85);
  return buildRaycastVehicleConfig(
    platform,
    movement,
    mobility,
    initialWheelRadiusForModel(model),
  );
}

/**
 * Analytical ray-vs-heightfield suspension raycaster.
 * Solves `P(t).y = terrain.getHeight(P(t).x, P(t).z)` along `P(t) = origin + t * dir`
 * in 4 Newton/secant iterations with zero allocations and exact parity with the
 * rendered desert terrain at every world coordinate.
 */
export function createTerrainSuspensionRaycaster(
  terrain: TerrainSampler,
): SuspensionRaycaster {
  return {
    castRay(
      origin: Readonly<THREE.Vector3>,
      direction: Readonly<THREE.Vector3>,
      maxDistance: number,
      out: SuspensionRayHit,
    ): boolean {
      const ox = origin.x;
      const oy = origin.y;
      const oz = origin.z;
      const dx = direction.x;
      const dy = direction.y;
      const dz = direction.z;

      // Signed clearance f(t) = rayY(t) - terrainY(rayXZ(t))
      const f0 = oy - terrain.getHeight(ox, oz);
      const endX = ox + dx * maxDistance;
      const endY = oy + dy * maxDistance;
      const endZ = oz + dz * maxDistance;
      const f1 = endY - terrain.getHeight(endX, endZ);

      // Ray starts already below terrain surface -> immediate full-compression hit
      if (f0 <= 0) {
        const groundY = oy - f0;
        out.hit = true;
        out.distance = 0;
        out.point.set(ox, groundY, oz);
        out.normal.set(0, 1, 0);
        return true;
      }

      // Ray endpoint is still above terrain -> wheel is airborne
      if (f1 > 0) {
        out.hit = false;
        out.distance = maxDistance;
        out.point.set(endX, endY, endZ);
        out.normal.set(0, 1, 0);
        return false;
      }

      // Bracketed root on [0, maxDistance]: 4 safeguarded secant/bisection steps
      // converge to < 0.1 mm on smooth simplex dunes.
      let tLo = 0;
      let fLo = f0;
      let tHi = maxDistance;
      let fHi = f1;
      let t = (fLo / Math.max(1e-6, fLo - fHi)) * maxDistance;

      for (let i = 0; i < 4; i += 1) {
        const px = ox + dx * t;
        const py = oy + dy * t;
        const pz = oz + dz * t;
        const ft = py - terrain.getHeight(px, pz);

        if (Math.abs(ft) < 1e-4) break;
        if (ft > 0) {
          tLo = t;
          fLo = ft;
        } else {
          tHi = t;
          fHi = ft;
        }
        const denom = fLo - fHi;
        const nextT =
          denom > 1e-6
            ? tLo + ((tHi - tLo) * fLo) / denom
            : 0.5 * (tLo + tHi);
        t = THREE.MathUtils.clamp(nextT, tLo, tHi);
      }

      const hitX = ox + dx * t;
      const hitZ = oz + dz * t;
      const hitY = terrain.getHeight(hitX, hitZ);

      out.hit = true;
      out.distance = t;
      out.point.set(hitX, hitY, hitZ);
      out.normal.set(0, 1, 0);
      return true;
    },
  };
}
