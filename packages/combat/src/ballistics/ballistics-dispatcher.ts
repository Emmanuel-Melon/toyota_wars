import * as THREE from "three";
import {
  AimRequest,
  AimSolution,
  BallisticsSolverMode,
  WeaponBallisticsConfig,
} from "./ballistics.types";
import { solveGravityAdjustedFlightTime } from "./travel-time";
import { solveInterceptTimeWithGravity } from "./lead-intercept";
import { calculateBallisticPitch } from "./aim-compensation";
import { applyBulletSpread } from "./spread";
import { arc3dSolver } from "./arc3d-solver";
import { stepped3dSolver } from "./stepped3d-solver";

export interface BallisticsSolver {
  solve(request: AimRequest): AimSolution | null;
}

const _zeroVec = new THREE.Vector3(0, 0, 0);
const _interceptScratch = new THREE.Vector3();

function clampPitch(pitch: number, config: WeaponBallisticsConfig): number {
  let clamped = pitch;
  if (config.minPitch !== undefined) {
    clamped = Math.max(config.minPitch, clamped);
  }
  if (config.maxPitch !== undefined) {
    clamped = Math.min(config.maxPitch, clamped);
  }
  return clamped;
}

function buildDirectionFromPitch(
  origin: Readonly<THREE.Vector3>,
  aimPoint: Readonly<THREE.Vector3>,
  pitch: number,
  outDir: THREE.Vector3,
): THREE.Vector3 {
  const dx = aimPoint.x - origin.x;
  const dz = aimPoint.z - origin.z;
  const horizLen = Math.hypot(dx, dz);

  if (horizLen <= 1e-6) {
    return outDir.set(0, Math.sin(pitch), Math.cos(pitch)).normalize();
  }

  const cosP = Math.cos(pitch);
  const invHoriz = cosP / horizLen;
  return outDir.set(dx * invHoriz, Math.sin(pitch), dz * invHoriz).normalize();
}

const flatIterativeSolver: BallisticsSolver = {
  solve({ origin, targetPos, targetVelocity = _zeroVec, config }) {
    const {
      muzzleSpeed,
      gravity,
      drag = 0,
      maxFlightTime = Infinity,
    } = config;

    if (!Number.isFinite(muzzleSpeed) || muzzleSpeed <= 1e-4) return null;

    const hasTargetSpeed = targetVelocity.lengthSq() > 1e-8;
    const aimPoint = new THREE.Vector3();
    let timeOfFlight: number;

    if (hasTargetSpeed) {
      _interceptScratch.subVectors(targetPos, origin);
      const solvedT = solveInterceptTimeWithGravity(
        _interceptScratch,
        targetVelocity,
        muzzleSpeed,
        gravity,
      );
      if (solvedT === null || solvedT <= 0 || solvedT > maxFlightTime) {
        return null;
      }
      timeOfFlight = solvedT;
      aimPoint.copy(targetPos).addScaledVector(targetVelocity, timeOfFlight);
    } else {
      const solvedT = solveGravityAdjustedFlightTime(
        origin,
        targetPos,
        muzzleSpeed,
        { gravity, drag },
      );
      if (solvedT <= 0 || solvedT > maxFlightTime) return null;
      timeOfFlight = solvedT;
      aimPoint.copy(targetPos);
    }

    const rawPitch = calculateBallisticPitch(
      origin,
      aimPoint,
      muzzleSpeed,
      gravity,
      drag,
    );
    const pitch = clampPitch(rawPitch, config);
    const launchDir = buildDirectionFromPitch(
      origin,
      aimPoint,
      pitch,
      new THREE.Vector3(),
    );

    return { launchDir, aimPoint, timeOfFlight, pitch };
  },
};

export class BallisticsDispatcher {
  private readonly solvers: Record<BallisticsSolverMode, BallisticsSolver>;

  constructor(
    overrides: Partial<Record<BallisticsSolverMode, BallisticsSolver>> = {},
  ) {
    this.solvers = {
      "flat-iterative": overrides["flat-iterative"] ?? flatIterativeSolver,
      "arc-3d": overrides["arc-3d"] ?? arc3dSolver,
      "stepped-3d": overrides["stepped-3d"] ?? stepped3dSolver,
    };
  }

  public registerSolver(
    mode: BallisticsSolverMode,
    solver: BallisticsSolver,
  ): void {
    this.solvers[mode] = solver;
  }

  public solveAim(request: AimRequest): AimSolution | null {
    return this.solvers[request.config.mode].solve(request);
  }

  public solveFiringDirection(
    request: AimRequest,
    outDir: THREE.Vector3,
    random: () => number = Math.random,
  ): THREE.Vector3 | null {
    const solution = this.solveAim(request);
    if (!solution) return null;

    outDir.copy(solution.launchDir);
    const spread = request.config.spreadAngle ?? 0;
    if (spread > 0) {
      applyBulletSpread(outDir, spread, random);
    }
    return outDir;
  }
}