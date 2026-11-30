import * as THREE from "three";
import {
  AimRequest,
  AimSolution,
  ArcBranch,
  WeaponBallisticsConfig,
} from "./ballistics.types";
import { BallisticsSolver } from "./ballistics-dispatcher";

const EPSILON = 1e-6;
const MIN_SPEED = 1e-4;

// Module-level scratch vectors to avoid per-shot allocations.
const _zeroVec = new THREE.Vector3(0, 0, 0);
const _deltaPos = new THREE.Vector3();
const _relPos = new THREE.Vector3();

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

/**
 * Solves tan(theta) for stationary target at (dx, dy, dz) with launch speed v
 * and downward gravity g > 0 using exact 2D range-elevation kinematics:
 *   dy = d * tan(theta) - (g * d^2) / (2 * v^2) * (1 + tan^2(theta))
 */
function solveTanPitchForHorizontalDist(
  horizDist: number,
  dy: number,
  speed: number,
  gravity: number,
  branch: ArcBranch,
): number | null {
  if (horizDist <= EPSILON) {
    // Purely vertical shot: straight up if above, straight down if below.
    if (Math.abs(dy) <= EPSILON) return 0;
    return dy > 0 ? Math.PI * 0.5 - 1e-4 : -Math.PI * 0.5 + 1e-4;
  }

  const vSq = speed * speed;
  const gHalf = 0.5 * gravity;

  // Quadratic in u = tan(theta): a * u^2 - d * u + c = 0
  const a = (gHalf * horizDist * horizDist) / vSq;
  const c = a + dy;

  if (a <= EPSILON) {
    // Near-zero gravity or near-infinite speed fallback: tan(theta) = dy / d.
    return dy / horizDist;
  }

  const discriminant = horizDist * horizDist - 4 * a * c;
  if (discriminant < 0) {
    // Target is outside maximum ballistic range for this speed and gravity.
    return null;
  }

  const sqrtDisc = Math.sqrt(discriminant);
  const invTwoA = 0.5 / a;

  // On (-pi/2, pi/2), tan(theta) increases monotonically with theta:
  // smaller u -> "low" trajectory, larger u -> "high" trajectory.
  const uLow = (horizDist - sqrtDisc) * invTwoA;
  const uHigh = (horizDist + sqrtDisc) * invTwoA;

  return branch === "high" ? uHigh : uLow;
}

/**
 * Evaluates f(t) = |p_target(t) - p_0 + 0.5 * g * t^2 * y_hat|^2 - (v * t)^2.
 * A root t > 0 means a valid ballistic trajectory of speed v reaches the
 * moving target at time t.
 */
function interceptResidualSq(
  t: number,
  origin: Readonly<THREE.Vector3>,
  targetPos: Readonly<THREE.Vector3>,
  targetVel: Readonly<THREE.Vector3>,
  speed: number,
  gravity: number,
): number {
  _relPos
    .copy(targetPos)
    .sub(origin)
    .addScaledVector(targetVel, t);
  _relPos.y -= 0.5 * gravity * t * t;

  const distSq = _relPos.lengthSq();
  const reach = speed * t;
  return distSq - reach * reach;
}

/**
 * Finds a positive intercept time t for a moving target by scanning/bracketing
 * and refining with bisection.
 */
function solveMovingInterceptTime(
  origin: Readonly<THREE.Vector3>,
  targetPos: Readonly<THREE.Vector3>,
  targetVel: Readonly<THREE.Vector3>,
  speed: number,
  gravity: number,
  maxTime: number,
  branch: ArcBranch,
): number | null {
  _deltaPos.subVectors(targetPos, origin);
  const horizDist = Math.hypot(_deltaPos.x, _deltaPos.z);
  const initialEst = Math.max(0.05, horizDist / Math.max(speed, MIN_SPEED));

  const samples = 64;
  const searchUpper = Math.min(maxTime, Math.max(initialEst * 3.5, 5));
  const dt = searchUpper / samples;

  let prevT = 1e-4;
  let prevF = interceptResidualSq(
    prevT,
    origin,
    targetPos,
    targetVel,
    speed,
    gravity,
  );

  const candidates: Array<[number, number, number, number]> = [];

  for (let i = 1; i <= samples; i++) {
    const currT = prevT + dt;
    const currF = interceptResidualSq(
      currT,
      origin,
      targetPos,
      targetVel,
      speed,
      gravity,
    );

    // Sign change brackets a root where projectile reach equals target distance.
    if ((prevF <= 0 && currF >= 0) || (prevF >= 0 && currF <= 0)) {
      candidates.push([prevT, prevF, currT, currF]);
    }

    prevT = currT;
    prevF = currF;
  }

  if (candidates.length === 0) return null;

  // For "low" arc, prefer the earliest valid intercept time;
  // for "high" arc (lofted), prefer a later valid intercept time when available.
  const chosen =
    branch === "high" ? candidates[candidates.length - 1] : candidates[0];

  let lo = chosen[0];
  let fLo = chosen[1];
  let hi = chosen[2];

  for (let iter = 0; iter < 36; iter++) {
    const mid = 0.5 * (lo + hi);
    const fMid = interceptResidualSq(
      mid,
      origin,
      targetPos,
      targetVel,
      speed,
      gravity,
    );

    if ((fLo <= 0 && fMid >= 0) || (fLo >= 0 && fMid <= 0)) {
      hi = mid;
    } else {
      lo = mid;
      fLo = fMid;
    }
  }

  const t = 0.5 * (lo + hi);
  return t > 0 && t <= maxTime ? t : null;
}

export const arc3dSolver: BallisticsSolver = {
  solve({ origin, targetPos, targetVelocity = _zeroVec, config }: AimRequest): AimSolution | null {
    const {
      muzzleSpeed,
      gravity,
      maxFlightTime = 60,
      arcBranch = "low",
    } = config;

    if (!Number.isFinite(muzzleSpeed) || muzzleSpeed <= MIN_SPEED) {
      return null;
    }

    const effectiveGravity = Math.max(0, gravity);
    const hasTargetSpeed = targetVelocity.lengthSq() > EPSILON * EPSILON;

    const aimPoint = new THREE.Vector3();
    let timeOfFlight: number;

    if (hasTargetSpeed) {
      const interceptT = solveMovingInterceptTime(
        origin,
        targetPos,
        targetVelocity,
        muzzleSpeed,
        effectiveGravity,
        maxFlightTime,
        arcBranch,
      );
      if (interceptT === null) return null;

      timeOfFlight = interceptT;
      aimPoint.copy(targetPos).addScaledVector(targetVelocity, timeOfFlight);
    } else {
      aimPoint.copy(targetPos);
      const dx = aimPoint.x - origin.x;
      const dz = aimPoint.z - origin.z;
      const horizDist = Math.hypot(dx, dz);

      const tanPitch = solveTanPitchForHorizontalDist(
        horizDist,
        aimPoint.y - origin.y,
        muzzleSpeed,
        effectiveGravity,
        arcBranch,
      );
      if (tanPitch === null) return null;

      const pitch = Math.atan(tanPitch);
      const cosP = Math.cos(pitch);
      const horizSpeed = muzzleSpeed * cosP;

      timeOfFlight =
        horizDist > EPSILON && horizSpeed > EPSILON
          ? horizDist / horizSpeed
          : Math.abs(aimPoint.y - origin.y) / muzzleSpeed;

      if (timeOfFlight <= 0 || timeOfFlight > maxFlightTime) {
        return null;
      }
    }

    const dx = aimPoint.x - origin.x;
    const dy = aimPoint.y - origin.y;
    const dz = aimPoint.z - origin.z;
    const horizDist = Math.hypot(dx, dz);

    const tanPitch = solveTanPitchForHorizontalDist(
      horizDist,
      dy,
      muzzleSpeed,
      effectiveGravity,
      arcBranch,
    );
    if (tanPitch === null) return null;

    const rawPitch = Math.atan(tanPitch);
    const pitch = clampPitch(rawPitch, config);

    const launchDir = new THREE.Vector3();
    if (horizDist <= EPSILON) {
      launchDir.set(0, Math.sin(pitch), Math.cos(pitch)).normalize();
    } else {
      const cosP = Math.cos(pitch);
      const invHoriz = cosP / horizDist;
      launchDir.set(dx * invHoriz, Math.sin(pitch), dz * invHoriz).normalize();
    }

    return {
      launchDir,
      aimPoint,
      timeOfFlight,
      pitch,
    };
  },
};