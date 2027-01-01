// lib/audio/audio.context.ts
import * as THREE from "three";
import { SPATIAL_AUDIO_CONFIG } from "./audio.config";

/** Minimal structural type — THREE.Vector3 satisfies this. */
export type AudioPosition = { x: number; y: number; z: number };

const MASTER_FILTER_OPEN_HZ = 20000;
const MASTER_FILTER_MUFFLED_HZ = 400;

let sharedCtx: AudioContext | null = null;
let sharedListener: THREE.AudioListener | null = null;
let masterFilter: BiquadFilterNode | null = null;
let masterMuffled = false;
let unlockInstalled = false;
const unlockCallbacks = new Set<() => void>();

function notifyUnlocked(): void {
  for (const cb of unlockCallbacks) cb();
}

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  if (!sharedCtx) {
    const AudioContextClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return null;
    sharedCtx = new AudioContextClass();
    THREE.AudioContext.setContext(sharedCtx);
  }

  return sharedCtx;
}

/**
 * Returns the single shared `THREE.AudioListener` backed by our shared
 * `AudioContext`, ready to be attached to the main chase camera and reused
 * across both score playback and 3D SFX.
 */
export function getSharedAudioListener(): THREE.AudioListener | null {
  const ctx = getAudioContext();
  if (!ctx) return null;

  if (!sharedListener) {
    THREE.AudioContext.setContext(ctx);
    sharedListener = new THREE.AudioListener();
  }
  return sharedListener;
}

/** Resumes the shared AudioContext if suspended and notifies waiting audio systems. */
export function resumeAudioContext(): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (ctx.state === "running") {
    notifyUnlocked();
    return;
  }

  if (ctx.state === "suspended") {
    void ctx
      .resume()
      .then(() => {
        if (ctx.state === "running") notifyUnlocked();
      })
      .catch(() => {});
  }
}

/**
 * Wires one-time `pointerdown` / `keydown` listeners to unlock browser Web Audio
 * on the first user gesture. Optional `onUnlock` fires as soon as the context
 * transitions to `"running"`.
 */
export function installAudioUnlock(onUnlock?: () => void): () => void {
  if (onUnlock) unlockCallbacks.add(onUnlock);

  if (typeof window !== "undefined") {
    const ctx = sharedCtx;
    if (ctx && ctx.state === "running") {
      onUnlock?.();
    } else if (!unlockInstalled) {
      unlockInstalled = true;
      const handleGesture = () => {
        const target = getAudioContext();
        if (!target) return;
        const finish = () => {
          if (target.state === "running") {
            window.removeEventListener("pointerdown", handleGesture);
            window.removeEventListener("keydown", handleGesture);
            unlockInstalled = false;
            notifyUnlocked();
          }
        };
        if (target.state === "running") {
          finish();
        } else {
          void target.resume().then(finish).catch(() => {});
        }
      };
      window.addEventListener("pointerdown", handleGesture, { passive: true });
      window.addEventListener("keydown", handleGesture, { passive: true });
    }
  }

  return () => {
    if (onUnlock) unlockCallbacks.delete(onUnlock);
  };
}

/**
 * Shared master output bus routed through a low-pass `BiquadFilterNode` so
 * dramatic death / failure sequences can smoothly muffle all game audio.
 */
export function getMasterAudioDestination(ctx: AudioContext): AudioNode {
  if (!masterFilter || masterFilter.context !== ctx) {
    masterFilter = ctx.createBiquadFilter();
    masterFilter.type = "lowpass";
    masterFilter.Q.value = 0.85;
    masterFilter.frequency.value = masterMuffled
      ? MASTER_FILTER_MUFFLED_HZ
      : MASTER_FILTER_OPEN_HZ;
    masterFilter.connect(ctx.destination);
  }
  return masterFilter;
}

/** Smoothly muffles all Web Audio output (20 kHz -> 400 Hz) on failure/death. */
export function muffleMasterAudio(durationSec = 1.0): void {
  masterMuffled = true;
  const ctx = sharedCtx;
  if (!ctx) return;
  const filter = getMasterAudioDestination(ctx) as BiquadFilterNode;
  const now = ctx.currentTime;
  const current = Math.max(
    MASTER_FILTER_MUFFLED_HZ,
    filter.frequency.value || MASTER_FILTER_OPEN_HZ,
  );
  filter.frequency.cancelScheduledValues(now);
  filter.frequency.setValueAtTime(current, now);
  filter.frequency.exponentialRampToValueAtTime(
    MASTER_FILTER_MUFFLED_HZ,
    now + Math.max(0.05, durationSec),
  );
}

/** Immediately restores full-spectrum Web Audio output (20 kHz) on restart/menu. */
export function restoreMasterAudio(): void {
  masterMuffled = false;
  const ctx = sharedCtx;
  if (!ctx || !masterFilter || masterFilter.context !== ctx) return;
  const now = ctx.currentTime;
  masterFilter.frequency.cancelScheduledValues(now);
  masterFilter.frequency.setValueAtTime(MASTER_FILTER_OPEN_HZ, now);
}

/**
 * Routes an audio node to the master bus. When `position` is provided the node
 * is wrapped in a PannerNode placed at that world position, giving distance
 * attenuation and stereo panning relative to the listener.
 */
export function createSpatialOutput(
  ctx: AudioContext,
  position?: AudioPosition,
): AudioNode {
  const master = getMasterAudioDestination(ctx);
  if (!position) return master;

  const panner = ctx.createPanner();
  panner.panningModel = SPATIAL_AUDIO_CONFIG.panningModel;
  panner.distanceModel = SPATIAL_AUDIO_CONFIG.distanceModel;
  panner.refDistance = SPATIAL_AUDIO_CONFIG.refDistance;
  panner.maxDistance = SPATIAL_AUDIO_CONFIG.maxDistance;
  panner.rolloffFactor = SPATIAL_AUDIO_CONFIG.rolloffFactor;

  if (panner.positionX) {
    panner.positionX.value = position.x;
    panner.positionY.value = position.y;
    panner.positionZ.value = position.z;
  } else {
    panner.setPosition?.(position.x, position.y, position.z);
  }

  panner.connect(master);
  return panner;
}

/**
 * Updates the Web Audio listener pose. Call once per frame with the camera's
 * world position and forward direction so positional sounds pan/attenuate
 * relative to what the player sees.
 */
export function updateAudioListener(
  position: AudioPosition,
  forward?: AudioPosition,
): void {
  const ctx = getAudioContext();
  if (!ctx) return;

  const listener = ctx.listener;
  if (listener.positionX) {
    listener.positionX.value = position.x;
    listener.positionY.value = position.y;
    listener.positionZ.value = position.z;
  } else {
    listener.setPosition?.(position.x, position.y, position.z);
  }

  if (!forward) return;
  if (listener.forwardX) {
    listener.forwardX.value = forward.x;
    listener.forwardY.value = forward.y;
    listener.forwardZ.value = forward.z;
    listener.upX.value = 0;
    listener.upY.value = 1;
    listener.upZ.value = 0;
  } else {
    listener.setOrientation?.(forward.x, forward.y, forward.z, 0, 1, 0);
  }
}
