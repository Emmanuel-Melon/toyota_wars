// apps/toyota-wars/feature/camera/camera-punch.ts
import * as THREE from "three";

export type CameraPunchOffset = {
  pitch: number;
  roll: number;
};

const SPRING_STIFFNESS = 195;
const SPRING_DAMPING = 20;
const MAX_ANGLE_RAD = 0.032;

const state = {
  pitch: 0,
  roll: 0,
  pitchVel: 0,
  rollVel: 0,
};

/**
 * Applies a brief, directional rotational kick (e.g. ~±0.02 rad) to the camera
 * rig when the player vehicle takes an enemy hit or nearby blast.
 */
export function triggerCameraHitPunch(
  damage: number,
  rightDot = 0,
  forwardDot = 1,
): void {
  // Light MG (~18 dmg) -> ~0.011 rad; heavy cannon/rocket (~55-75 dmg) -> ~0.024 rad
  const intensity = THREE.MathUtils.clamp(0.008 + (damage / 75) * 0.016, 0.008, 0.026);
  const velScale = 14.5;

  // Hit from right jolts roll left; hit from front kicks nose/pitch up slightly
  const rollDir =
    Math.abs(rightDot) > 0.12
      ? -Math.sign(rightDot) * (0.65 + 0.35 * Math.abs(rightDot))
      : Math.random() < 0.5
        ? -0.7
        : 0.7;
  const pitchDir =
    Math.abs(forwardDot) > 0.15
      ? Math.sign(forwardDot) * (0.55 + 0.45 * Math.abs(forwardDot))
      : 0.6;

  state.rollVel += rollDir * intensity * velScale;
  state.pitchVel += pitchDir * intensity * velScale * 0.75;
}

export function resetCameraHitPunch(): void {
  state.pitch = 0;
  state.roll = 0;
  state.pitchVel = 0;
  state.rollVel = 0;
}

/**
 * Advances the critically damped camera punch spring (zero allocations).
 */
export function stepCameraHitPunch(
  delta: number,
  out: CameraPunchOffset,
): CameraPunchOffset {
  const dt = Math.min(Math.max(0, delta), 0.05);
  if (
    dt > 0 &&
    (Math.abs(state.pitch) > 1e-5 ||
      Math.abs(state.roll) > 1e-5 ||
      Math.abs(state.pitchVel) > 1e-4 ||
      Math.abs(state.rollVel) > 1e-4)
  ) {
    const pitchAcc =
      -SPRING_STIFFNESS * state.pitch - SPRING_DAMPING * state.pitchVel;
    const rollAcc =
      -SPRING_STIFFNESS * state.roll - SPRING_DAMPING * state.rollVel;
    state.pitchVel += pitchAcc * dt;
    state.rollVel += rollAcc * dt;
    state.pitch = THREE.MathUtils.clamp(
      state.pitch + state.pitchVel * dt,
      -MAX_ANGLE_RAD,
      MAX_ANGLE_RAD,
    );
    state.roll = THREE.MathUtils.clamp(
      state.roll + state.rollVel * dt,
      -MAX_ANGLE_RAD,
      MAX_ANGLE_RAD,
    );
  } else if (
    Math.abs(state.pitch) <= 1e-5 &&
    Math.abs(state.roll) <= 1e-5
  ) {
    state.pitch = 0;
    state.roll = 0;
    state.pitchVel = 0;
    state.rollVel = 0;
  }

  out.pitch = state.pitch;
  out.roll = state.roll;
  return out;
}
