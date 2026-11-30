import * as THREE from "three";

export type BallisticsSolverMode =
  | "flat-iterative"
  | "arc-3d"
  | "stepped-3d";

export type ArcBranch = "low" | "high";

export interface SteppedSolverOptions {
  /** Fixed simulation step in seconds (e.g., 0.02 for 50 Hz). */
  timeStep?: number;
  /** Maximum simulation duration in seconds before giving up. */
  maxSimTime?: number;
  /** Acceptable miss radius at target position in world units. */
  hitTolerance?: number;
}

export interface WeaponBallisticsConfig {
  mode: BallisticsSolverMode;
  /** Initial projectile speed along the launch direction (units/sec). */
  muzzleSpeed: number;
  /** Downward acceleration magnitude (units/sec^2; positive means -Y). */
  gravity: number;
  /** Linear/exponential drag coefficient (0 for vacuum/no drag). */
  drag?: number;
  /** Maximum cone half-angle spread in radians (applied after aiming). */
  spreadAngle?: number;
  /** Optional clamp on predicted flight time in seconds. */
  maxFlightTime?: number;
  /** Preferred trajectory branch for arc solvers ("low" default, "high" for lofted artillery). */
  arcBranch?: ArcBranch;
  /** Optional clamp on launch elevation angle in radians. */
  minPitch?: number;
  maxPitch?: number;
  /** Options used when `mode` is `"stepped-3d"`. */
  stepped?: SteppedSolverOptions;
}

export interface AimSolution {
  /** Normalized launch direction vector (from origin toward compensated aim point). */
  launchDir: THREE.Vector3;
  /** World-space aim point (accounts for target motion and/or gravity drop). */
  aimPoint: THREE.Vector3;
  /** Estimated flight time in seconds. */
  timeOfFlight: number;
  /** Launch pitch angle in radians above the XZ horizontal plane. */
  pitch: number;
}

export interface AimRequest {
  origin: Readonly<THREE.Vector3>;
  targetPos: Readonly<THREE.Vector3>;
  targetVelocity?: Readonly<THREE.Vector3>;
  config: Readonly<WeaponBallisticsConfig>;
}