// apps/toyota-wars/lib/vehicles/raycast-vehicle.types.ts
import type * as THREE from "three";
import type { TankBodyConfig } from "@/lib/movement/movement.types";

export type WheelCorner = "FL" | "FR" | "RL" | "RR";

export type WheelDriveLayout = "4wd" | "rwd" | "fwd";

export interface WheelAnchorConfig {
  readonly key: WheelCorner;
  readonly steers: boolean;
  readonly driven: boolean;
  /** Fraction of total engine torque routed to this wheel (sums to 1 across driven wheels). */
  readonly driveShare: number;
  /** Local chassis X position (meters; +X is driver-left in Three.js +Z-forward frame). */
  readonly localX: number;
  /** Local chassis Z position (meters; +Z is forward). */
  readonly localZ: number;
}

export interface SuspensionRayHit {
  hit: boolean;
  /** Distance from ray origin along ray direction to hit point (meters). */
  distance: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

/**
 * Pluggable raycast interface for suspension queries.
 * Default implementation intersects the analytical TerrainSampler heightfield;
 * static ramps/bridges can be layered on without changing the vehicle solver.
 */
export interface SuspensionRaycaster {
  castRay(
    origin: Readonly<THREE.Vector3>,
    direction: Readonly<THREE.Vector3>,
    maxDistance: number,
    out: SuspensionRayHit,
  ): boolean;
}

export interface RaycastVehicleConfig {
  /** Base movement limits (speeds, radius, fuel) shared with TankBodyConfig. */
  readonly movement: TankBodyConfig;
  /** Vehicle mass in kilograms. */
  readonly mass: number;
  /** Gravity magnitude in m/s² (slightly higher than 9.81 keeps desert jumps punchy). */
  readonly gravity: number;
  /** Chassis box dimensions [width, height, length] used to compute diagonal inertia tensor. */
  readonly chassisDimensions: readonly [number, number, number];
  /** Multiplier on roll inertia to fine-tune lean responsiveness. */
  readonly rollInertiaScale: number;
  /**
   * Local Center of Mass offset relative to the chassis visual origin (vehicleRef).
   * Negative Y shifts the CoM downward below the geometric center to prevent rollovers.
   */
  readonly comOffset: readonly [number, number, number];
  /** Unloaded suspension spring length from anchor to wheel center at full droop (meters). */
  readonly suspensionRestLength: number;
  /** Target static compression when parked on flat ground (meters). */
  readonly targetStaticSag: number;
  /** Effective tire radius in world meters. */
  readonly wheelRadius: number;
  /** Fraction of critical damping (0.55–0.75 gives firm, non-bouncy desert shocks). */
  readonly dampingRatio: number;
  /** Anti-roll bar stiffness as a fraction of single-wheel spring stiffness. */
  readonly antiRollRatio: number;
  /** Drive layout (4WD default for desert Land Cruiser / Hilux). */
  readonly driveLayout: WheelDriveLayout;
  /** Peak longitudinal engine acceleration at launch (m/s²). */
  readonly launchAcceleration: number;
  /** Peak braking deceleration (m/s²). */
  readonly brakingDeceleration: number;
  /** Rolling resistance coefficient (linear speed damping in s⁻¹). */
  readonly rollingDrag: number;
  /** Aerodynamic quadratic drag coefficient (m⁻¹). */
  readonly aeroDrag: number;
  /** Lateral velocity cancellation stiffness (s⁻¹) for front / rear tires. */
  readonly lateralStiffnessFront: number;
  readonly lateralStiffnessRear: number;
  /** Peak lateral friction coefficient (fraction of static wheel load) before sand drift. */
  readonly lateralGripFront: number;
  readonly lateralGripRear: number;
  /** High-speed rear grip multiplier (tapers down slightly at top speed to invite controlled drifts). */
  readonly highSpeedRearGripFactor: number;
  /** Steering angle limits in radians (low speed → high speed taper). */
  readonly maxSteerLowSpeedRad: number;
  readonly maxSteerHighSpeedRad: number;
  /** Steering response rate (rad/s) when turning in vs. self-centering. */
  readonly steerTurnRate: number;
  readonly steerReturnRate: number;
  /** Linear/angular air & ground stability damping (s⁻¹). */
  readonly angularDamping: number;
  /** Local XZ anchor layout for FL, FR, RL, RR. */
  readonly wheels: readonly [
    WheelAnchorConfig,
    WheelAnchorConfig,
    WheelAnchorConfig,
    WheelAnchorConfig,
  ];
}

export interface RaycastWheelState {
  readonly key: WheelCorner;
  readonly steers: boolean;
  readonly driven: boolean;
  /** Whether the wheel raycast hit the ground on the latest physics step. */
  grounded: boolean;
  /** Spring compression in meters [0, suspensionRestLength]. */
  compression: number;
  /** Raycast distance from anchor to hit point (or maxRayLength if airborne). */
  hitDistance: number;
  /** Suspension vertical displacement relative to static rest hub height (meters). */
  suspensionOffset: number;
  /** Current wheel steer angle around chassis +Y (radians). */
  steerAngle: number;
  /** Accumulated wheel spin angle around local +X (radians). */
  spinAngle: number;
  /** Measured lateral slide speed at tire contact (m/s). */
  lateralSlip: number;
  /** Measured longitudinal speed at tire contact (m/s). */
  forwardSpeed: number;
  /** Vertical suspension force applied on the latest substep (Newtons). */
  suspensionForce: number;
  /** World-space contact point on the ground (or full-droop tip when airborne). */
  readonly worldContact: THREE.Vector3;
}
