// lib/audio/audio.context.ts
import * as THREE from "three";
import { SPATIAL_AUDIO_CONFIG } from "./audio.config";

/** Minimal structural type — THREE.Vector3 satisfies this. */
export type AudioPosition = { x: number; y: number; z: number };

export type AudioVoicePriority = "low" | "normal" | "high";

const MASTER_FILTER_OPEN_HZ = 20000;
const MASTER_FILTER_MUFFLED_HZ = 400;

/**
 * Hard ceiling on simultaneous one-shot SFX voices so heavy firefights can
 * never saturate the real-time Web Audio render thread (2.67 ms / quantum at
 * 48 kHz) and trigger CoreAudio/Chromium dropouts across music and SFX.
 */
const MAX_NORMAL_VOICES = 24;
const MAX_HIGH_VOICES = 32;

let sharedCtx: AudioContext | null = null;
let sharedListener: THREE.AudioListener | null = null;
let masterFilter: BiquadFilterNode | null = null;
let masterLimiter: DynamicsCompressorNode | null = null;
let masterGain: GainNode | null = null;
let sfxBus: GainNode | null = null;
let sfxCompressor: DynamicsCompressorNode | null = null;
let sharedNoiseBuffer: AudioBuffer | null = null;

let masterMuffled = false;
let unlockInstalled = false;
let lifecycleInstalled = false;
const unlockCallbacks = new Set<() => void>();

let activeOneShotVoices = 0;
const categoryLastPlayedMs = new Map<string, number>();

const listenerPosition = { x: 0, y: 0, z: 0, valid: false };

function notifyUnlocked(): void {
  for (const cb of unlockCallbacks) cb();
}

function getSafeOpenFilterHz(ctx: AudioContext): number {
  // Stay comfortably below Nyquist even on 16–24 kHz Bluetooth HFP devices
  return Math.min(MASTER_FILTER_OPEN_HZ, Math.max(2000, ctx.sampleRate * 0.45));
}

function handleGestureUnlock(): void {
  const target = getAudioContext();
  if (!target) return;

  const finish = () => {
    if (target.state === "running") {
      detachGestureUnlock();
      notifyUnlocked();
    }
  };

  if (target.state === "running") {
    finish();
  } else {
    void target.resume().then(finish).catch(() => {});
  }
}

function attachGestureUnlock(): void {
  if (typeof window === "undefined" || unlockInstalled) return;
  unlockInstalled = true;
  window.addEventListener("pointerdown", handleGestureUnlock, { passive: true });
  window.addEventListener("keydown", handleGestureUnlock, { passive: true });
}

function detachGestureUnlock(): void {
  if (typeof window === "undefined" || !unlockInstalled) return;
  unlockInstalled = false;
  window.removeEventListener("pointerdown", handleGestureUnlock);
  window.removeEventListener("keydown", handleGestureUnlock);
}

function installLifecycleRecovery(): void {
  if (typeof window === "undefined" || lifecycleInstalled) return;
  lifecycleInstalled = true;

  const tryRecover = () => {
    if (
      typeof document !== "undefined" &&
      document.visibilityState === "hidden"
    ) {
      return;
    }
    const ctx = sharedCtx;
    if (!ctx) return;
    if (ctx.state !== "running") {
      attachGestureUnlock();
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") {
            detachGestureUnlock();
            notifyUnlocked();
          }
        })
        .catch(() => {});
    }
  };

  document.addEventListener("visibilitychange", tryRecover);
  window.addEventListener("focus", tryRecover);
}

function bindContextStateRecovery(ctx: AudioContext): void {
  ctx.addEventListener("statechange", () => {
    if (ctx.state === "running") {
      detachGestureUnlock();
      notifyUnlocked();
      return;
    }
    // Re-arm gesture unlock if the browser/OS suspends or interrupts audio
    // (e.g. Bluetooth route switch, tab throttling, CoreAudio hiccup).
    attachGestureUnlock();
    if (
      typeof document === "undefined" ||
      document.visibilityState !== "hidden"
    ) {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") {
            detachGestureUnlock();
            notifyUnlocked();
          }
        })
        .catch(() => {});
    }
  });
}

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  if (!sharedCtx) {
    const AudioContextClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return null;
    sharedCtx = new AudioContextClass({ latencyHint: "interactive" });
    THREE.AudioContext.setContext(sharedCtx);
    bindContextStateRecovery(sharedCtx);
    installLifecycleRecovery();
    if (sharedCtx.state !== "running") {
      attachGestureUnlock();
    }
  }

  return sharedCtx;
}

/** True only when the shared Web Audio context is actively rendering. */
export function isAudioContextRunning(ctx: AudioContext | null): ctx is AudioContext {
  return ctx !== null && ctx.state === "running";
}

/**
 * Returns the single shared `THREE.AudioListener` backed by our shared
 * `AudioContext` (for callers that explicitly need a Three.js listener).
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
    detachGestureUnlock();
    notifyUnlocked();
    return;
  }

  attachGestureUnlock();
  void ctx
    .resume()
    .then(() => {
      if (ctx.state === "running") {
        detachGestureUnlock();
        notifyUnlocked();
      }
    })
    .catch(() => {});
}

/**
 * Subscribes `onUnlock` to fire whenever Web Audio is (or recovers back to)
 * `"running"`, and ensures gesture unlock listeners are active while suspended.
 */
export function installAudioUnlock(onUnlock?: () => void): () => void {
  if (onUnlock) unlockCallbacks.add(onUnlock);

  if (typeof window !== "undefined") {
    const ctx = sharedCtx;
    if (ctx && ctx.state === "running") {
      onUnlock?.();
    } else {
      attachGestureUnlock();
    }
  }

  return () => {
    if (onUnlock) unlockCallbacks.delete(onUnlock);
  };
}

/**
 * Builds the shared master bus chain:
 *   - SFX sub-bus: `sfxBus -> sfxCompressor (glue) -> masterFilter`
 *   - Music sub-bus: connects directly to `masterFilter` (so heavy SFX
 *     compression never pumps or crushes the score, while death muffle still
 *     affects everything uniformly)
 *   - Master tail: `masterFilter -> masterLimiter -> masterGain -> destination`
 */
function ensureMasterBus(ctx: AudioContext): void {
  if (
    masterFilter &&
    masterLimiter &&
    masterGain &&
    sfxBus &&
    sfxCompressor &&
    masterFilter.context === ctx
  ) {
    return;
  }

  masterFilter = ctx.createBiquadFilter();
  masterFilter.type = "lowpass";
  masterFilter.Q.value = 0.707;
  masterFilter.frequency.value = masterMuffled
    ? MASTER_FILTER_MUFFLED_HZ
    : getSafeOpenFilterHz(ctx);

  // Protective master brick-wall limiter prevents digital clipping / OS mute
  masterLimiter = ctx.createDynamicsCompressor();
  masterLimiter.threshold.value = -2.5;
  masterLimiter.knee.value = 6;
  masterLimiter.ratio.value = 12;
  masterLimiter.attack.value = 0.002;
  masterLimiter.release.value = 0.1;

  masterGain = ctx.createGain();
  masterGain.gain.value = 0.92;

  masterFilter.connect(masterLimiter);
  masterLimiter.connect(masterGain);
  masterGain.connect(ctx.destination);

  // Dedicated SFX bus compressor keeps stacked gunfire/explosions controlled
  sfxBus = ctx.createGain();
  sfxBus.gain.value = 0.85;

  sfxCompressor = ctx.createDynamicsCompressor();
  sfxCompressor.threshold.value = -10;
  sfxCompressor.knee.value = 12;
  sfxCompressor.ratio.value = 6;
  sfxCompressor.attack.value = 0.003;
  sfxCompressor.release.value = 0.14;

  sfxBus.connect(sfxCompressor);
  sfxCompressor.connect(masterFilter);
}

/**
 * Master destination for gameplay SFX (routed through the SFX bus compressor
 * before the shared failure-muffle filter and protective master limiter).
 */
export function getMasterAudioDestination(ctx: AudioContext): AudioNode {
  ensureMasterBus(ctx);
  return sfxBus!;
}

/**
 * Master destination for music/score tracks (bypasses SFX bus compression so
 * gunfire never pumps the soundtrack, while sharing the muffle filter and
 * protective master limiter).
 */
export function getMusicAudioDestination(ctx: AudioContext): AudioNode {
  ensureMasterBus(ctx);
  return masterFilter!;
}

/**
 * Safely cancels in-flight AudioParam ramps without snapping back to the
 * previous scheduled anchor (fixes sudden gain drops to 0.0001 mid-fade),
 * then schedules a smooth ramp to `targetValue`.
 */
export function safeRampAudioParam(
  param: AudioParam,
  targetValue: number,
  durationSec: number,
  ctx: AudioContext,
  mode: "linear" | "exponential" = "linear",
): void {
  if (!Number.isFinite(targetValue) || !Number.isFinite(durationSec)) return;
  const now = ctx.currentTime;
  const dur = Math.max(0.005, durationSec);
  const current = Number.isFinite(param.value) ? param.value : targetValue;
  const clampedTarget =
    mode === "exponential" ? Math.max(0.0001, targetValue) : targetValue;
  const clampedCurrent =
    mode === "exponential" ? Math.max(0.0001, current) : current;

  const holdable = param as AudioParam & {
    cancelAndHoldAtTime?: (t: number) => AudioParam;
  };
  if (typeof holdable.cancelAndHoldAtTime === "function") {
    try {
      holdable.cancelAndHoldAtTime(now);
    } catch {
      param.cancelScheduledValues(now);
      param.setValueAtTime(clampedCurrent, now);
    }
  } else {
    param.cancelScheduledValues(now);
    param.setValueAtTime(clampedCurrent, now);
  }

  if (mode === "exponential") {
    param.exponentialRampToValueAtTime(clampedTarget, now + dur);
  } else {
    param.linearRampToValueAtTime(clampedTarget, now + dur);
  }
}

/** Smoothly muffles all Web Audio output (open -> 400 Hz) on failure/death. */
export function muffleMasterAudio(durationSec = 1.0): void {
  masterMuffled = true;
  const ctx = sharedCtx;
  if (!ctx) return;
  ensureMasterBus(ctx);
  if (!masterFilter) return;
  safeRampAudioParam(
    masterFilter.frequency,
    MASTER_FILTER_MUFFLED_HZ,
    Math.max(0.05, durationSec),
    ctx,
    "exponential",
  );
}

/** Immediately restores full-spectrum Web Audio output on restart/menu. */
export function restoreMasterAudio(): void {
  masterMuffled = false;
  const ctx = sharedCtx;
  if (!ctx || !masterFilter || masterFilter.context !== ctx) return;
  const now = ctx.currentTime;
  const openHz = getSafeOpenFilterHz(ctx);
  masterFilter.frequency.cancelScheduledValues(now);
  masterFilter.frequency.setValueAtTime(openHz, now);
}

/**
 * Shared 2-second white-noise AudioBuffer reused across all procedural gunshots,
 * explosions, whizzes, and impacts (zero per-shot AudioBuffer allocations).
 */
export function getSharedWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (sharedNoiseBuffer && sharedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return sharedNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  sharedNoiseBuffer = buffer;
  return buffer;
}

/** True when `position` has finite coordinates. */
export function isValidAudioPosition(
  position?: AudioPosition,
): position is AudioPosition {
  return (
    position !== undefined &&
    Number.isFinite(position.x) &&
    Number.isFinite(position.y) &&
    Number.isFinite(position.z)
  );
}

/**
 * Fast squared-distance check against the current listener position so sounds
 * outside audible range are culled before creating any Web Audio nodes.
 */
export function isWithinAudioRange(
  position: AudioPosition | undefined,
  maxDistance: number,
): boolean {
  if (!position || !listenerPosition.valid) return true;
  if (!isValidAudioPosition(position)) return false;
  const dx = position.x - listenerPosition.x;
  const dy = position.y - listenerPosition.y;
  const dz = position.z - listenerPosition.z;
  return dx * dx + dy * dy + dz * dz <= maxDistance * maxDistance;
}

/**
 * Squared distance from listener to `position`, or `0` if non-spatial / unknown.
 */
export function distanceSqToAudioListener(
  position?: AudioPosition,
): number {
  if (!position || !listenerPosition.valid) return 0;
  if (!isValidAudioPosition(position)) return Number.POSITIVE_INFINITY;
  const dx = position.x - listenerPosition.x;
  const dy = position.y - listenerPosition.y;
  const dz = position.z - listenerPosition.z;
  return dx * dx + dy * dy + dz * dz;
}

/**
 * Enforces per-category rate limits and a global concurrent voice ceiling so
 * intense multi-vehicle firefights never starve the Web Audio render thread.
 */
export function tryAcquireAudioVoice(
  category: string,
  minIntervalMs: number,
  priority: AudioVoicePriority = "normal",
): boolean {
  const cap = priority === "high" ? MAX_HIGH_VOICES : MAX_NORMAL_VOICES;
  if (activeOneShotVoices >= cap) return false;

  if (minIntervalMs > 0) {
    const nowMs =
      typeof performance !== "undefined" ? performance.now() : Date.now();
    const lastMs = categoryLastPlayedMs.get(category) ?? -Infinity;
    if (nowMs - lastMs < minIntervalMs) return false;
    categoryLastPlayedMs.set(category, nowMs);
  }

  activeOneShotVoices += 1;
  return true;
}

/** Releases a previously acquired one-shot voice slot. */
export function releaseAudioVoice(): void {
  if (activeOneShotVoices > 0) {
    activeOneShotVoices -= 1;
  }
}

/**
 * Ensures one-shot audio subgraphs (BufferSource/Oscillator + Filter + Gain +
 * Panner) disconnect cleanly on playback end and release their voice budget.
 */
export function attachAutoCleanup(
  source: AudioScheduledSourceNode,
  nodes: readonly (AudioNode | null | undefined)[],
  releaseVoice = true,
): void {
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (releaseVoice) releaseAudioVoice();
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (!node) continue;
      try {
        node.disconnect();
      } catch {
        // already disconnected
      }
    }
  };
  source.onended = cleanup;
}

/**
 * Routes a sound to the SFX master bus, optionally wrapped in a PannerNode at
 * `position`. Returns both the entry `output` node and the created `panner`
 * (if any) so callers can disconnect the panner when the one-shot finishes.
 */
export function createSpatialOutputWithCleanup(
  ctx: AudioContext,
  position?: AudioPosition,
): { output: AudioNode; panner: PannerNode | null } {
  const master = getMasterAudioDestination(ctx);
  if (!isValidAudioPosition(position)) {
    return { output: master, panner: null };
  }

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
  return { output: panner, panner };
}

/**
 * Routes an audio node to the master SFX bus (legacy convenience wrapper).
 */
export function createSpatialOutput(
  ctx: AudioContext,
  position?: AudioPosition,
): AudioNode {
  return createSpatialOutputWithCleanup(ctx, position).output;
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
  if (!isValidAudioPosition(position)) return;

  listenerPosition.x = position.x;
  listenerPosition.y = position.y;
  listenerPosition.z = position.z;
  listenerPosition.valid = true;

  const ctx = sharedCtx;
  if (!ctx || ctx.state !== "running") return;

  const listener = ctx.listener;
  if (listener.positionX) {
    listener.positionX.value = position.x;
    listener.positionY.value = position.y;
    listener.positionZ.value = position.z;
  } else {
    listener.setPosition?.(position.x, position.y, position.z);
  }

  if (!isValidAudioPosition(forward)) return;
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
