// apps/toyota-wars/lib/game/failure-sequence.ts
import { useSyncExternalStore } from "react";
import * as THREE from "three";
import {
  muffleMasterAudio,
  restoreMasterAudio,
} from "@/lib/audio/audio.context";

export type FailureReason =
  | "vehicle-destroyed"
  | "convoy-escaped"
  | "mission-failed";

export const FAILURE_SLOWMO_TARGET = 0.15;
export const FAILURE_SLOWMO_RAMP_SEC = 0.3;
export const FAILURE_HEADLINE_DELAY_SEC = 0.5;
export const FAILURE_ACTIONS_DELAY_SEC = 1.8;
export const FAILURE_EARLY_SKIP_SEC = 0.5;

export type FailureRuntimeState = {
  active: boolean;
  timeScale: number;
  deathTimer: number;
  reason: FailureReason;
  focusPosition: THREE.Vector3;
};

export type FailureUiSnapshot = {
  readonly active: boolean;
  readonly reason: FailureReason;
  readonly sequenceId: number;
};

const state: FailureRuntimeState = {
  active: false,
  timeScale: 1,
  deathTimer: 0,
  reason: "vehicle-destroyed",
  focusPosition: new THREE.Vector3(),
};

let snapshot: FailureUiSnapshot = {
  active: false,
  reason: "vehicle-destroyed",
  sequenceId: 0,
};

const listeners = new Set<() => void>();

function notify(): void {
  snapshot = {
    active: state.active,
    reason: state.reason,
    sequenceId: snapshot.sequenceId + 1,
  };
  for (const listener of listeners) listener();
}

export function getFailureState(): Readonly<FailureRuntimeState> {
  return state;
}

export function getFailureSnapshot(): FailureUiSnapshot {
  return snapshot;
}

export function subscribeFailureSequence(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useFailureSequence(): FailureUiSnapshot {
  return useSyncExternalStore(
    subscribeFailureSequence,
    getFailureSnapshot,
    getFailureSnapshot,
  );
}

/**
 * Transitions the runtime into the slow-motion `FAILING` sequence:
 * records focus position & reason, resets `deathTimer = 0`, and muffles
 * Web Audio (`20 kHz -> 400 Hz` over `1.0 s`).
 */
export function enterFailureSequence(
  focusPosition: { readonly x: number; readonly y: number; readonly z: number },
  reason: FailureReason,
): void {
  if (state.active) return;
  state.active = true;
  state.timeScale = 1;
  state.deathTimer = 0;
  state.reason = reason;
  state.focusPosition.set(focusPosition.x, focusPosition.y, focusPosition.z);
  muffleMasterAudio(1.0);
  notify();
}

/**
 * Steps the slow-motion ramp and unscaled death timer once per animation frame.
 * Called inside `FrameLoopProvider` using clamped `rawDelta`.
 */
export function stepFailureSequence(rawDelta: number): void {
  if (!state.active) {
    state.timeScale = 1;
    return;
  }
  const dt = Math.min(Math.max(0, rawDelta), 0.1);
  state.deathTimer += dt;
  const rampRate = (1 - FAILURE_SLOWMO_TARGET) / FAILURE_SLOWMO_RAMP_SEC;
  state.timeScale = Math.max(
    FAILURE_SLOWMO_TARGET,
    state.timeScale - rampRate * dt,
  );
}

/**
 * Cleanly resets all failure-sequence side effects (timeScale, timer, audio
 * low-pass filter, and canvas desaturation state) before restarting or exiting.
 */
export function resetFailureSequence(): void {
  restoreMasterAudio();
  if (!state.active && state.timeScale === 1 && state.deathTimer === 0) return;
  state.active = false;
  state.timeScale = 1;
  state.deathTimer = 0;
  notify();
}
