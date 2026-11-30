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
const MIN_DRAG = 1e-8;

// Module-level scratch vectors to avoid per-shot allocations.
const _zeroVec = new THREE.Vector3(0, 0, 0);
const _pos = new THREE.Vector3();
const _vel = new THREE.Vector3();
const _targetAtT = new THREE.Vector3();
const _diff = new THREE.Vector3();

interface RolloutResult {
  minDistSq: number;
  timeAtMinDist: number;
  closestPos: THREE.Vector3;
  reachedTarget: boolean;
}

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

function setLaunchVelocity(
  origin: Readonly<THREE.Vector3>,
  target: Readonly<THREE.Vector3>,
  pitch: number,
  speed: number,
  outVel: THREE.Vector3,
): THREE.Vector3 {
  const dx = target.x - origin.x;
  const dz = target.z - origin.z;
  const horizLen = Math.hypot(dx, dz);
  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);

  if (horizLen <= EPSILON) {
    return outVel.set(0, speed * sinP, speed * cosP);
  }

  const horizSpeed = (speed * cosP) / horizLen;
  return outVel.set(dx * horizSpeed, speed * sinP, dz * horizSpeed);
}

/**
 * Steps a 3D projectile forward with fixed dt under uniform gravity (-Y) and
 * exponential velocity decay v(t + dt) = v(t) * exp(-drag * dt), tracking
 * closest approach to targetPos + targetVel * t.
 */
function rolloutTrajectory(
  origin: Readonly<THREE.Vector3>,
  targetPos: Readonly<THREE.Vector3>,
  targetVel: Readonly<THREE.Vector3>,
  pitch: number,
  config: WeaponBallisticsConfig,
): RolloutResult {
  const speed = config.muzzleSpeed;
  const gravity = Math.max(0, config.gravity);
  const drag = Math.max(0, config.drag ?? 0);
  const dt = Math.max(1e-4, config.stepped?.timeStep ?? 0.02);
  const maxTime = Math.max(
    dt,
    config.stepped?.maxSimTime ?? config.maxFlightTime ?? 45,
  );
  const hitRadius = Math.max(0.05, config.stepped?.hitTolerance ?? 1.5);
  const hitRadiusSq = hitRadius * hitRadius;

  const hasDrag = drag > MIN_DRAG;
  const terminal = hasDrag ? gravity / drag : 0;

  _pos.copy(origin);
  setLaunchVelocity(origin, targetPos, pitch, speed, _vel);

  let minDistSq = Infinity;
  let timeAtMinDist = 0;
  let reachedTarget = false;
  const closestPos = new THREE.Vector3().copy(_pos);

  const steps = Math.ceil(maxTime / dt);
  let elapsed = 0;

  for (let i = 1; i <= steps; i++) {
    const stepDt = i === steps ? Math.max(0, maxTime - elapsed) : dt;
    if (stepDt <= 0) break;

    if (hasDrag) {
      const decay = Math.exp(-drag * stepDt);
      const travel = -Math.expm1(-drag * stepDt) / drag;
      const verticalRise = (_vel.y + terminal) * travel;

      _pos.x += _vel.x * travel;
      _pos.y += verticalRise - terminal * stepDt;
      _pos.z += _vel.z * travel;
      _vel.x *= decay;
      _vel.z *= decay;
      _vel.y = (_vel.y + terminal) * decay - terminal;
    } else {
      _pos.addScaledVector(_vel, stepDt);
      _pos.y -= 0.5 * gravity * stepDt * stepDt;
      _vel.y -= gravity * stepDt;
    }
    elapsed += stepDt;

    _targetAtT.copy(targetPos).addScaledVector(targetVel, elapsed);
    _diff.subVectors(_pos, _targetAtT);
    const distSq = _diff.lengthSq();

    if (distSq < minDistSq) {
      minDistSq = distSq;
      timeAtMinDist = elapsed;
      closestPos.copy(_pos);
    }

    if (distSq <= hitRadiusSq) {
      reachedTarget = true;
      break;
    }
  }

  return {
    minDistSq,
    timeAtMinDist,
    closestPos,
    reachedTarget,
  };
}

/**
 * Searches launch pitch across a coarse grid and refines locally around the
 * best candidate for the requested arc branch ("low" vs "high").
 */
function findBestPitchForBranch(
  origin: Readonly<THREE.Vector3>,
  targetPos: Readonly<THREE.Vector3>,
  targetVel: Readonly<THREE.Vector3>,
  config: WeaponBallisticsConfig,
  branch: ArcBranch,
): { pitch: number; rollout: RolloutResult } | null {
  const minPitch = clampPitch(config.minPitch ?? -Math.PI * 0.45, config);
  const maxPitch = clampPitch(config.maxPitch ?? Math.PI * 0.45, config);
  if (maxPitch < minPitch) return null;

  const coarseSamples = 48;
  const span = maxPitch - minPitch;
  const step = coarseSamples > 0 ? span / coarseSamples : 0;

  let bestPitch: number | null = null;
  let bestRollout: RolloutResult | null = null;

  const isBetter = (
    candidate: RolloutResult,
    current: RolloutResult | null,
  ): boolean => {
    if (!current) return true;
    const hitTolerance = Math.max(0.05, config.stepped?.hitTolerance ?? 1.5);
    const tolSq = hitTolerance * hitTolerance;
    const candHit = candidate.minDistSq <= tolSq;
    const currHit = current.minDistSq <= tolSq;

    if (candHit && !currHit) return true;
    if (!candHit && currHit) return false;

    // Within hit tolerance, prefer earlier flight time for "low" arc or
    // later/lofted flight time for "high" arc; outside tolerance, minimize miss.
    if (candHit && currHit) {
      return branch === "high"
        ? candidate.timeAtMinDist > current.timeAtMinDist
        : candidate.timeAtMinDist < current.timeAtMinDist;
    }

    return candidate.minDistSq < current.minDistSq;
  };

  for (let i = 0; i <= coarseSamples; i++) {
    const pitch = minPitch + step * i;
    const rollout = rolloutTrajectory(
      origin,
      targetPos,
      targetVel,
      pitch,
      config,
    );
    if (isBetter(rollout, bestRollout)) {
      bestPitch = pitch;
      bestRollout = rollout;
    }
  }

  if (bestPitch === null || bestRollout === null) return null;

  // Local golden-section / window refinement around bestPitch.
  let low = Math.max(minPitch, bestPitch - step * 1.5);
  let high = Math.min(maxPitch, bestPitch + step * 1.5);
  const refineSteps = 16;
  const refineStep = (high - low) / refineSteps;

  for (let j = 0; j <= refineSteps; j++) {
    const pitch = low + refineStep * j;
    const rollout = rolloutTrajectory(
      origin,
      targetPos,
      targetVel,
      pitch,
      config,
    );
    if (isBetter(rollout, bestRollout)) {
      bestPitch = pitch;
      bestRollout = rollout;
    }
  }

  return { pitch: bestPitch, rollout: bestRollout };
}

export const stepped3dSolver: BallisticsSolver = {
  solve({
    origin,
    targetPos,
    targetVelocity = _zeroVec,
    config,
  }: AimRequest): AimSolution | null {
    if (!Number.isFinite(config.muzzleSpeed) || config.muzzleSpeed <= MIN_SPEED) {
      return null;
    }

    const branch: ArcBranch = config.arcBranch ?? "low";
    const match = findBestPitchForBranch(
      origin,
      targetPos,
      targetVelocity,
      config,
      branch,
    );
    if (!match) return null;

    const hitTolerance = Math.max(0.05, config.stepped?.hitTolerance ?? 1.5);
    if (match.rollout.minDistSq > hitTolerance * hitTolerance) {
      // Target is beyond range or outside elevation/time envelope.
      return null;
    }

    const timeOfFlight = match.rollout.timeAtMinDist;
    if (
      timeOfFlight <= 0 ||
      (config.maxFlightTime !== undefined && timeOfFlight > config.maxFlightTime)
    ) {
      return null;
    }

    const dx = targetPos.x - origin.x;
    const dz = targetPos.z - origin.z;
    const horizLen = Math.hypot(dx, dz);
    const cosP = Math.cos(match.pitch);
    const sinP = Math.sin(match.pitch);

    const launchDir =
      horizLen <= EPSILON
        ? new THREE.Vector3(0, sinP, cosP).normalize()
        : new THREE.Vector3(
            (dx * cosP) / horizLen,
            sinP,
            (dz * cosP) / horizLen,
          ).normalize();

    const aimPoint = new THREE.Vector3()
      .copy(targetPos)
      .addScaledVector(targetVelocity, timeOfFlight);

    return {
      launchDir,
      aimPoint,
      timeOfFlight,
      pitch: match.pitch,
    };
  },
};