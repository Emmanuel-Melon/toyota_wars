// lib/audio/audio.gunshot.ts
import {
  WEAPONS,
  type ProceduralWeaponAudioKind,
  type WeaponId,
} from "@toyota/combat";
import {
  attachAutoCleanup,
  createSpatialOutputWithCleanup,
  getAudioContext,
  getSharedWhiteNoiseBuffer,
  isAudioContextRunning,
  isWithinAudioRange,
  releaseAudioVoice,
  tryAcquireAudioVoice,
  type AudioPosition,
} from "./audio.context";

const AI_SHOT_MAX_RANGE = 340;
const PLAYER_SHOT_MIN_INTERVAL_MS = 40;
const AI_SHOT_MIN_INTERVAL_MS = 65;

/**
 * Weapon MP3 assets are 4–6s long; capping rapid-fire shots with a clean tail
 * fade keeps them punchy while preventing hundreds of overlapping stereo voices
 * from starving the Web Audio render thread during sustained firefights.
 */
const MAX_SAMPLE_DURATION_BY_WEAPON: Partial<
  Record<WeaponId, { maxSec: number; fadeSec: number }>
> = {
  zu23: { maxSec: 0.72, fadeSec: 0.2 },
  dshk: { maxSec: 0.78, fadeSec: 0.22 },
  type63: { maxSec: 1.85, fadeSec: 0.35 },
};

export class ProceduralGunshot {
  private static sampleBuffers = new Map<string, Promise<AudioBuffer | null>>();
  private static decodedBuffers = new Map<string, AudioBuffer>();

  private static getContext(): AudioContext | null {
    return getAudioContext();
  }

  public static play(
    weapon: WeaponId,
    position?: AudioPosition,
    volumeScale = 1,
    isPlayer = false,
  ): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx)) return;

    if (!isPlayer && !isWithinAudioRange(position, AI_SHOT_MAX_RANGE)) {
      return;
    }

    const category = isPlayer ? "shot:player" : `shot:ai:${weapon}`;
    const minInterval = isPlayer
      ? PLAYER_SHOT_MIN_INTERVAL_MS
      : AI_SHOT_MIN_INTERVAL_MS;
    const priority = isPlayer ? "high" : "normal";

    if (!tryAcquireAudioVoice(category, minInterval, priority)) {
      return;
    }

    const audio = WEAPONS[weapon].audio;
    if (audio.kind === "sample") {
      const buffer = this.decodedBuffers.get(audio.src);
      if (buffer) {
        this.playDecodedSample(
          ctx,
          weapon,
          buffer,
          (audio.volume ?? 1) * volumeScale,
          position,
        );
        return;
      }

      // Kick off preload in the background and use procedural fallback immediately
      void this.loadSample(ctx, audio.src);
      if (audio.fallback) {
        this.playProcedural(ctx, audio.fallback, position, volumeScale);
        return;
      }
      releaseAudioVoice();
      return;
    }

    this.playProcedural(ctx, audio.kind, position, volumeScale);
  }

  public static preloadAll(): void {
    const ctx = this.getContext();
    if (!ctx) return;

    for (const weapon of Object.values(WEAPONS)) {
      if (weapon.audio.kind === "sample") {
        void this.loadSample(ctx, weapon.audio.src);
      }
    }
  }

  private static loadSample(
    ctx: AudioContext,
    src: string,
  ): Promise<AudioBuffer | null> {
    let pending = this.sampleBuffers.get(src);
    if (!pending) {
      pending = fetch(src)
        .then((response) => {
          if (!response.ok) {
            throw new Error(`Failed to load weapon audio: ${src}`);
          }
          return response.arrayBuffer();
        })
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => {
          this.decodedBuffers.set(src, buffer);
          return buffer;
        })
        .catch((error) => {
          console.warn("Unable to decode weapon audio:", error);
          this.sampleBuffers.delete(src);
          return null;
        });
      this.sampleBuffers.set(src, pending);
    }
    return pending;
  }

  private static playDecodedSample(
    ctx: AudioContext,
    weapon: WeaponId,
    buffer: AudioBuffer,
    volume: number,
    position?: AudioPosition,
  ): void {
    try {
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      // Subtle pitch variance breaks up robotic comb-filtering during rapid fire
      source.playbackRate.value = 0.96 + Math.random() * 0.08;

      const gainNode = ctx.createGain();
      const safeVol = Math.max(0.001, Math.min(1.8, volume));
      gainNode.gain.setValueAtTime(safeVol, now);

      const { output, panner } = createSpatialOutputWithCleanup(ctx, position);
      source.connect(gainNode);
      gainNode.connect(output);

      const cap = MAX_SAMPLE_DURATION_BY_WEAPON[weapon];
      const maxDur = cap ? Math.min(buffer.duration, cap.maxSec) : buffer.duration;
      if (cap && maxDur < buffer.duration) {
        const fadeStart = Math.max(now + 0.02, now + maxDur - cap.fadeSec);
        gainNode.gain.setValueAtTime(safeVol, fadeStart);
        gainNode.gain.linearRampToValueAtTime(0.0001, now + maxDur);
        attachAutoCleanup(source, [source, gainNode, panner], true);
        source.start(now);
        source.stop(now + maxDur + 0.01);
      } else {
        attachAutoCleanup(source, [source, gainNode, panner], true);
        source.start(now);
      }
    } catch (error) {
      releaseAudioVoice();
      console.warn("Weapon audio playback failed:", error);
    }
  }

  private static playProcedural(
    ctx: AudioContext,
    kind: ProceduralWeaponAudioKind,
    position?: AudioPosition,
    volumeScale = 1,
  ): void {
    switch (kind) {
      case "heavyMg":
        this.playHeavyMg(ctx, position, volumeScale);
        break;
      case "autocannon":
        this.playAutocannon(ctx, position, volumeScale);
        break;
      case "rocket":
        this.playRocket(ctx, position, volumeScale);
        break;
    }
  }

  private static playHeavyMg(
    ctx: AudioContext,
    position?: AudioPosition,
    volumeScale = 1,
  ): void {
    try {
      const { output, panner } = createSpatialOutputWithCleanup(ctx, position);
      const now = ctx.currentTime;
      const duration = 0.35;
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = getSharedWhiteNoiseBuffer(ctx);
      noiseSource.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(4000, now);
      filter.frequency.exponentialRampToValueAtTime(150, now + 0.12);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(Math.max(0.001, volumeScale), now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(output);

      attachAutoCleanup(noiseSource, [noiseSource, filter, gainNode, panner], true);
      noiseSource.start(now, Math.random() * 1.2);
      noiseSource.stop(now + duration);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported:", error);
    }
  }

  private static playAutocannon(
    ctx: AudioContext,
    position?: AudioPosition,
    volumeScale = 1,
  ): void {
    try {
      const { output, panner } = createSpatialOutputWithCleanup(ctx, position);
      const now = ctx.currentTime;
      const duration = 0.22;
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = getSharedWhiteNoiseBuffer(ctx);
      noiseSource.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(5200, now);
      filter.frequency.exponentialRampToValueAtTime(700, now + 0.08);
      filter.Q.setValueAtTime(0.8, now);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(Math.max(0.001, 1.2 * volumeScale), now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(output);

      attachAutoCleanup(noiseSource, [noiseSource, filter, gainNode, panner], true);
      noiseSource.start(now, Math.random() * 1.2);
      noiseSource.stop(now + duration);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported:", error);
    }
  }

  private static playRocket(
    ctx: AudioContext,
    position?: AudioPosition,
    volumeScale = 1,
  ): void {
    try {
      const { output, panner } = createSpatialOutputWithCleanup(ctx, position);
      const now = ctx.currentTime;
      const duration = 0.7;
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = getSharedWhiteNoiseBuffer(ctx);
      noiseSource.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.exponentialRampToValueAtTime(80, now + duration);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(Math.max(0.001, 1.4 * volumeScale), now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      const thump = ctx.createOscillator();
      thump.type = "sine";
      thump.frequency.setValueAtTime(110, now);
      thump.frequency.exponentialRampToValueAtTime(38, now + 0.35);

      const thumpGain = ctx.createGain();
      thumpGain.gain.setValueAtTime(Math.max(0.001, 0.9 * volumeScale), now);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);

      noiseSource.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(output);
      thump.connect(thumpGain);
      thumpGain.connect(output);

      attachAutoCleanup(
        noiseSource,
        [noiseSource, filter, gainNode, thump, thumpGain, panner],
        true,
      );
      noiseSource.start(now, Math.random() * 1.0);
      noiseSource.stop(now + duration);
      thump.start(now);
      thump.stop(now + 0.4);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported:", error);
    }
  }
}
