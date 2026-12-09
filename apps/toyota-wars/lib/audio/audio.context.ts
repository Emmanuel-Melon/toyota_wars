// lib/audio/audio.context.ts
import { SPATIAL_AUDIO_CONFIG } from "./audio.config";

/** Minimal structural type — THREE.Vector3 satisfies this. */
export type AudioPosition = { x: number; y: number; z: number };

let sharedCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;

  if (!sharedCtx) {
    const AudioContextClass =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return null;
    sharedCtx = new AudioContextClass();
  }

  if (sharedCtx.state === "suspended") {
    void sharedCtx.resume();
  }

  return sharedCtx;
}

/**
 * Routes an audio node to the output. When `position` is provided the node
 * is wrapped in a PannerNode placed at that world position, giving distance
 * attenuation and stereo panning relative to the listener.
 */
export function createSpatialOutput(
  ctx: AudioContext,
  position?: AudioPosition,
): AudioNode {
  if (!position) return ctx.destination;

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

  panner.connect(ctx.destination);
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
