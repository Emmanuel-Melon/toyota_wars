// lib/audio/audio.procedural.ts
import { MOVEMENT_CONFIG } from "@/lib/movement/movement.config";
import { SPEED_SENSE_CONFIG } from "@/lib/vehicles/speed-sense";
import {
  attachAutoCleanup,
  createSpatialOutputWithCleanup,
  distanceSqToAudioListener,
  getAudioContext,
  getMasterAudioDestination,
  getSharedWhiteNoiseBuffer,
  isAudioContextRunning,
  isValidAudioPosition,
  isWithinAudioRange,
  releaseAudioVoice,
  tryAcquireAudioVoice,
  type AudioPosition,
  type AudioVoicePriority,
} from "./audio.context";

type VehicleLoop = {
  source: AudioBufferSourceNode;
  gain: GainNode;
  panner: PannerNode | null;
};

const MAX_AI_VEHICLE_LOOPS = 5;
const AI_VEHICLE_LOOP_RANGE = 160;
const AI_VEHICLE_LOOP_RANGE_SQ = AI_VEHICLE_LOOP_RANGE * AI_VEHICLE_LOOP_RANGE;

const PRELOAD_SAMPLES = [
  "/audio/toyota.mp3",
  "/audio/bullet.mp3",
  "/audio/explosion_car.mp3",
  "/audio/type63_explosioN.mp3",
] as const;

export class ProceduralAudio {
  private static sampleBuffers = new Map<string, Promise<AudioBuffer | null>>();
  private static decodedBuffers = new Map<string, AudioBuffer>();
  private static vehicleSource: AudioBufferSourceNode | null = null;
  private static vehicleGain: GainNode | null = null;
  private static vehicleSourcePending = false;
  private static windSource: AudioBufferSourceNode | null = null;
  private static windFilter: BiquadFilterNode | null = null;
  private static windGain: GainNode | null = null;
  private static windNoiseBuffer: AudioBuffer | null = null;
  private static vehicleLoops = new Map<string, VehicleLoop>();
  private static vehicleLoopPending = new Set<string>();

  private static getContext(): AudioContext | null {
    return getAudioContext();
  }

  public static preloadAll(): void {
    const ctx = this.getContext();
    if (!ctx) return;
    for (let i = 0; i < PRELOAD_SAMPLES.length; i += 1) {
      void this.loadSample(ctx, PRELOAD_SAMPLES[i]);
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
            throw new Error(`Failed to load audio sample: ${src}`);
          }
          return response.arrayBuffer();
        })
        .then((data) => ctx.decodeAudioData(data))
        .then((buffer) => {
          this.decodedBuffers.set(src, buffer);
          return buffer;
        })
        .catch((error) => {
          console.warn("Unable to decode audio sample:", error);
          this.sampleBuffers.delete(src);
          return null;
        });
      this.sampleBuffers.set(src, pending);
    }
    return pending;
  }

  private static playSampleVoice(options: {
    src: string;
    category: string;
    minIntervalMs: number;
    maxRange: number;
    priority?: AudioVoicePriority;
    position?: AudioPosition;
    playbackRate?: number;
    maxDurationSec?: number;
    fadeOutSec?: number;
    volume?: number;
    fallback?: (ctx: AudioContext) => void;
  }): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx)) return;
    if (!isWithinAudioRange(options.position, options.maxRange)) return;
    if (
      !tryAcquireAudioVoice(
        options.category,
        options.minIntervalMs,
        options.priority ?? "normal",
      )
    ) {
      return;
    }

    const buffer = this.decodedBuffers.get(options.src);
    if (!buffer) {
      void this.loadSample(ctx, options.src);
      if (options.fallback) {
        options.fallback(ctx);
      } else {
        releaseAudioVoice();
      }
      return;
    }

    try {
      const now = ctx.currentTime;
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      if (
        options.playbackRate !== undefined &&
        options.playbackRate !== 1 &&
        Number.isFinite(options.playbackRate)
      ) {
        source.playbackRate.value = options.playbackRate;
      }

      const gainNode = ctx.createGain();
      const vol = Math.max(0.001, options.volume ?? 1);
      gainNode.gain.setValueAtTime(vol, now);

      const { output, panner } = createSpatialOutputWithCleanup(
        ctx,
        options.position,
      );
      source.connect(gainNode);
      gainNode.connect(output);

      const maxDur =
        options.maxDurationSec !== undefined
          ? Math.min(buffer.duration, options.maxDurationSec)
          : buffer.duration;
      const fadeSec = options.fadeOutSec ?? 0.25;

      if (maxDur < buffer.duration) {
        const fadeStart = Math.max(now + 0.02, now + maxDur - fadeSec);
        gainNode.gain.setValueAtTime(vol, fadeStart);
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
      console.warn("Audio sample playback failed:", error);
    }
  }

  public static playRocketExplosion(position?: AudioPosition): void {
    const rate = 0.93 + Math.random() * 0.14;
    this.playSampleVoice({
      src: "/audio/type63_explosioN.mp3",
      category: "explosion:rocket",
      minIntervalMs: 70,
      maxRange: 420,
      priority: "high",
      position,
      playbackRate: rate,
      maxDurationSec: 2.6,
      fadeOutSec: 0.45,
      fallback: (ctx) => this.playExplosionVoice(ctx, position),
    });
  }

  public static playVehicleExplosion(position?: AudioPosition): void {
    this.playSampleVoice({
      src: "/audio/explosion_car.mp3",
      category: "explosion:vehicle",
      minIntervalMs: 80,
      maxRange: 420,
      priority: "high",
      position,
      maxDurationSec: 2.8,
      fadeOutSec: 0.5,
      fallback: (ctx) => this.playExplosionVoice(ctx, position),
    });
  }

  public static playBulletImpact(position?: AudioPosition): void {
    this.playSampleVoice({
      src: "/audio/bullet.mp3",
      category: "impact:bullet",
      minIntervalMs: 55,
      maxRange: 140,
      priority: "low",
      position,
      playbackRate: 0.94 + Math.random() * 0.12,
      maxDurationSec: 0.55,
      fadeOutSec: 0.18,
      volume: 0.72,
      fallback: (ctx) => this.playMetalImpactVoice(ctx, position),
    });
  }

  private static async startVehicleAudioAsync(): Promise<void> {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx) || this.vehicleSource || this.vehicleSourcePending) {
      return;
    }

    this.vehicleSourcePending = true;
    try {
      const buffer = await this.loadSample(ctx, "/audio/toyota.mp3");
      if (!buffer || this.vehicleSource) return;

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain);
      gain.connect(getMasterAudioDestination(ctx));
      source.start();
      this.vehicleSource = source;
      this.vehicleGain = gain;
    } catch (error) {
      console.warn("Vehicle audio playback failed:", error);
    } finally {
      this.vehicleSourcePending = false;
    }
  }

  public static startVehicleAudio(): void {
    void this.startVehicleAudioAsync();
  }

  public static setVehicleAudioSpeed(speed: number): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx) || !this.vehicleGain || !Number.isFinite(speed)) {
      return;
    }

    const ratio = Math.min(1, Math.abs(speed) / MOVEMENT_CONFIG.body.maxSpeed);
    const level = ratio <= 0.02 ? 0 : 0.08 + ratio * 0.32;
    this.vehicleGain.gain.setTargetAtTime(level, ctx.currentTime, 0.08);
    this.vehicleSource?.playbackRate.setTargetAtTime(
      0.85 + ratio * 0.3,
      ctx.currentTime,
      0.12,
    );
  }

  public static stopVehicleAudio(): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx) || !this.vehicleGain) return;
    this.vehicleGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }

  private static getOrCreatePinkNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (
      this.windNoiseBuffer &&
      this.windNoiseBuffer.sampleRate === ctx.sampleRate
    ) {
      return this.windNoiseBuffer;
    }

    const durationSec = 2;
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Paul Kellet's 7-pole pink noise filter for natural rushing desert air
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = pink * 0.11;
    }

    // Crossfade the final 1024 samples with the start for a click-free 2s loop
    const fadeSamples = Math.min(1024, Math.floor(length * 0.05));
    for (let i = 0; i < fadeSamples; i += 1) {
      const t = i / fadeSamples;
      const tailIdx = length - fadeSamples + i;
      data[tailIdx] = data[tailIdx] * (1 - t) + data[i] * t;
    }

    this.windNoiseBuffer = buffer;
    return buffer;
  }

  private static ensureWindLoop(ctx: AudioContext): void {
    if (this.windSource && this.windFilter && this.windGain) return;
    const cfg = SPEED_SENSE_CONFIG.windAudio;
    const source = ctx.createBufferSource();
    source.buffer = this.getOrCreatePinkNoiseBuffer(ctx);
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = cfg.minFreq;
    filter.Q.value = cfg.minQ;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(getMasterAudioDestination(ctx));
    source.start();

    this.windSource = source;
    this.windFilter = filter;
    this.windGain = gain;
  }

  /** Updates the bandpass-filtered procedural wind loop from normalized windFactor (0..1). */
  public static updateWindLoop(windFactor: number): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx) || !Number.isFinite(windFactor)) return;

    const clamped = Math.max(0, Math.min(1, windFactor));
    if (clamped <= 0.002) {
      if (this.windGain) {
        this.windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
      }
      return;
    }

    this.ensureWindLoop(ctx);
    if (!this.windFilter || !this.windGain) return;

    const cfg = SPEED_SENSE_CONFIG.windAudio;
    const targetFreq = cfg.minFreq + (cfg.maxFreq - cfg.minFreq) * clamped;
    const targetQ = cfg.minQ + (cfg.maxQ - cfg.minQ) * clamped;
    const targetGain = cfg.maxGain * Math.pow(clamped, 0.9);
    this.windFilter.frequency.setTargetAtTime(targetFreq, ctx.currentTime, 0.06);
    this.windFilter.Q.setTargetAtTime(targetQ, ctx.currentTime, 0.06);
    this.windGain.gain.setTargetAtTime(targetGain, ctx.currentTime, 0.06);
  }

  public static stopWindLoop(): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx) || !this.windGain) return;
    this.windGain.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
  }

  public static startVehicleLoop(id: string): void {
    void this.startVehicleLoopAsync(id);
  }

  private static async startVehicleLoopAsync(id: string): Promise<void> {
    const ctx = this.getContext();
    if (
      !isAudioContextRunning(ctx) ||
      this.vehicleLoops.has(id) ||
      this.vehicleLoopPending.has(id) ||
      this.vehicleLoops.size + this.vehicleLoopPending.size >=
        MAX_AI_VEHICLE_LOOPS
    ) {
      return;
    }
    this.vehicleLoopPending.add(id);
    try {
      const buffer = await this.loadSample(ctx, "/audio/toyota.mp3");
      if (
        !buffer ||
        this.vehicleLoops.has(id) ||
        this.vehicleLoops.size >= MAX_AI_VEHICLE_LOOPS
      ) {
        return;
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      const panner = ctx.createPanner();
      panner.panningModel = "equalpower";
      panner.distanceModel = "inverse";
      panner.refDistance = 20;
      panner.maxDistance = AI_VEHICLE_LOOP_RANGE;
      panner.rolloffFactor = 1.5;

      source.connect(gain);
      gain.connect(panner);
      panner.connect(getMasterAudioDestination(ctx));
      source.start();
      this.vehicleLoops.set(id, { source, gain, panner });
    } catch (error) {
      console.warn("Vehicle loop playback failed:", error);
    } finally {
      this.vehicleLoopPending.delete(id);
    }
  }

  public static setVehicleLoop(
    id: string,
    speed: number,
    position?: AudioPosition,
  ): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx) || !Number.isFinite(speed)) return;

    // Cull distant AI engine loops to keep active PannerNode count low
    if (position && distanceSqToAudioListener(position) > AI_VEHICLE_LOOP_RANGE_SQ) {
      if (this.vehicleLoops.has(id)) {
        this.stopVehicleLoop(id);
      }
      return;
    }

    const loop = this.vehicleLoops.get(id);
    if (!loop) {
      if (this.vehicleLoops.size < MAX_AI_VEHICLE_LOOPS) {
        this.startVehicleLoop(id);
      }
      return;
    }

    const ratio = Math.min(1, Math.abs(speed) / MOVEMENT_CONFIG.body.maxSpeed);
    const level = ratio <= 0.02 ? 0 : 0.06 + ratio * 0.24;
    loop.gain.gain.setTargetAtTime(level, ctx.currentTime, 0.1);
    loop.source.playbackRate.setTargetAtTime(
      0.85 + ratio * 0.3,
      ctx.currentTime,
      0.12,
    );

    if (isValidAudioPosition(position) && loop.panner) {
      const p = loop.panner;
      if (p.positionX) {
        p.positionX.value = position.x;
        p.positionY.value = position.y;
        p.positionZ.value = position.z;
      } else {
        p.setPosition?.(position.x, position.y, position.z);
      }
    }
  }

  public static stopVehicleLoop(id: string): void {
    const ctx = this.getContext();
    const loop = this.vehicleLoops.get(id);
    if (!loop) return;
    if (isAudioContextRunning(ctx)) {
      loop.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    } else {
      loop.gain.gain.value = 0;
    }
    const source = loop.source;
    setTimeout(() => {
      try {
        source.stop();
      } catch {
        /* already stopped */
      }
      try {
        source.disconnect();
        loop.gain.disconnect();
        loop.panner?.disconnect();
      } catch {
        /* ignore */
      }
    }, 120);
    this.vehicleLoops.delete(id);
  }

  public static stopAllVehicleLoops(): void {
    for (const id of Array.from(this.vehicleLoops.keys())) {
      this.stopVehicleLoop(id);
    }
  }

  public static playMetalImpact(position?: AudioPosition): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx)) return;
    if (!isWithinAudioRange(position, 140)) return;
    if (!tryAcquireAudioVoice("impact:metal", 55, "low")) return;
    this.playMetalImpactVoice(ctx, position);
  }

  private static playMetalImpactVoice(
    ctx: AudioContext,
    position?: AudioPosition,
  ): void {
    try {
      const { output, panner } = createSpatialOutputWithCleanup(ctx, position);
      const now = ctx.currentTime;
      const duration = 0.15;

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = getSharedWhiteNoiseBuffer(ctx);
      noiseSource.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(1200 + Math.random() * 400, now);
      filter.Q.setValueAtTime(5, now);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.65, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(output);

      attachAutoCleanup(noiseSource, [noiseSource, filter, gainNode, panner], true);
      noiseSource.start(now, Math.random() * 1.4);
      noiseSource.stop(now + duration);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported yet:", error);
    }
  }

  public static playRockImpact(position?: AudioPosition): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx)) return;
    if (!isWithinAudioRange(position, 140)) return;
    if (!tryAcquireAudioVoice("impact:rock", 65, "low")) return;

    try {
      const { output, panner } = createSpatialOutputWithCleanup(ctx, position);
      const now = ctx.currentTime;
      const duration = 0.14;

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = getSharedWhiteNoiseBuffer(ctx);
      noiseSource.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(650, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + duration);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.5, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(output);

      attachAutoCleanup(noiseSource, [noiseSource, filter, gainNode, panner], true);
      noiseSource.start(now, Math.random() * 1.4);
      noiseSource.stop(now + duration);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported yet:", error);
    }
  }

  public static playExplosion(position?: AudioPosition): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx)) return;
    if (!isWithinAudioRange(position, 420)) return;
    if (!tryAcquireAudioVoice("explosion:generic", 70, "high")) return;
    this.playExplosionVoice(ctx, position);
  }

  private static playExplosionVoice(
    ctx: AudioContext,
    position?: AudioPosition,
  ): void {
    try {
      const { output, panner } = createSpatialOutputWithCleanup(ctx, position);
      const now = ctx.currentTime;
      const duration = 1.35;

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = getSharedWhiteNoiseBuffer(ctx);
      noiseSource.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1150, now);
      filter.frequency.exponentialRampToValueAtTime(48, now + duration * 0.88);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.001, now);
      gainNode.gain.exponentialRampToValueAtTime(0.95, now + 0.012);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(output);

      const thump = ctx.createOscillator();
      thump.type = "sine";
      thump.frequency.setValueAtTime(95, now);
      thump.frequency.exponentialRampToValueAtTime(24, now + duration * 0.7);

      const thumpGain = ctx.createGain();
      thumpGain.gain.setValueAtTime(0.001, now);
      thumpGain.gain.exponentialRampToValueAtTime(0.7, now + 0.018);
      thumpGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.8);

      thump.connect(thumpGain);
      thumpGain.connect(output);

      attachAutoCleanup(
        noiseSource,
        [noiseSource, filter, gainNode, thump, thumpGain, panner],
        true,
      );
      noiseSource.start(now, Math.random() * 0.5);
      noiseSource.stop(now + duration);
      thump.start(now);
      thump.stop(now + duration);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported yet:", error);
    }
  }

  public static playVehicleCollision(
    closingSpeed = 0,
    position?: AudioPosition,
  ): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx) || !Number.isFinite(closingSpeed)) return;
    if (!isWithinAudioRange(position, 160)) return;
    if (!tryAcquireAudioVoice("impact:collision", 90, "normal")) return;

    try {
      const { output, panner } = createSpatialOutputWithCleanup(ctx, position);
      const now = ctx.currentTime;
      const intensity = Math.max(0, Math.min(1, closingSpeed / 20));
      const duration = 0.22 + intensity * 0.12;

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = getSharedWhiteNoiseBuffer(ctx);
      noiseSource.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(700 + intensity * 900, now);
      filter.frequency.exponentialRampToValueAtTime(70, now + duration * 0.8);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.22 + intensity * 0.5, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(output);

      const thud = ctx.createOscillator();
      thud.type = "sine";
      thud.frequency.setValueAtTime(95 + intensity * 35, now);
      thud.frequency.exponentialRampToValueAtTime(45, now + duration * 0.7);

      const thudGain = ctx.createGain();
      thudGain.gain.setValueAtTime(0.18 + intensity * 0.35, now);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 0.8);

      thud.connect(thudGain);
      thudGain.connect(output);

      attachAutoCleanup(
        noiseSource,
        [noiseSource, filter, gainNode, thud, thudGain, panner],
        true,
      );
      noiseSource.start(now, Math.random() * 1.2);
      noiseSource.stop(now + duration);
      thud.start(now);
      thud.stop(now + duration);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported yet:", error);
    }
  }

  public static playBulletWhizz(position?: AudioPosition): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx)) return;
    if (!isWithinAudioRange(position, 60)) return;
    if (!tryAcquireAudioVoice("whizz", 60, "normal")) return;

    try {
      const { output, panner } = createSpatialOutputWithCleanup(ctx, position);
      const now = ctx.currentTime;
      const pitch = 0.9 + Math.random() * 0.25;
      const noiseBuf = getSharedWhiteNoiseBuffer(ctx);

      // 1. Sharp supersonic crack transient (24ms)
      const crackDur = 0.024;
      const crackSrc = ctx.createBufferSource();
      crackSrc.buffer = noiseBuf;
      crackSrc.loop = true;
      crackSrc.playbackRate.value = pitch;

      const crackFilter = ctx.createBiquadFilter();
      crackFilter.type = "highpass";
      crackFilter.frequency.setValueAtTime(1800 * pitch, now);

      const crackGain = ctx.createGain();
      crackGain.gain.setValueAtTime(0.55, now);
      crackGain.gain.exponentialRampToValueAtTime(0.001, now + crackDur);

      crackSrc.connect(crackFilter);
      crackFilter.connect(crackGain);
      crackGain.connect(output);

      // 2. Descending Doppler zip tail
      const duration = 0.19;
      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuf;
      noiseSource.loop = true;
      noiseSource.playbackRate.value = pitch;

      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime((4200 + Math.random() * 1400) * pitch, now);
      filter.frequency.exponentialRampToValueAtTime(700 * pitch, now + duration);
      filter.Q.setValueAtTime(2.6, now);

      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0.36, now);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noiseSource.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(output);

      attachAutoCleanup(
        noiseSource,
        [
          crackSrc,
          crackFilter,
          crackGain,
          noiseSource,
          filter,
          gainNode,
          panner,
        ],
        true,
      );
      crackSrc.start(now, Math.random() * 1.4);
      crackSrc.stop(now + crackDur);
      noiseSource.start(now, Math.random() * 1.4);
      noiseSource.stop(now + duration);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported yet:", error);
    }
  }

  /**
   * Short metallic bolt-rack + rising lock-on warning tone played before a
   * Primary Attack Token holder opens a high-accuracy burst on the player.
   */
  public static playAttackTelegraph(position?: AudioPosition): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx)) return;
    if (!tryAcquireAudioVoice("telegraph", 250, "high")) return;

    try {
      const now = ctx.currentTime;
      const { output: spatialOut, panner } = createSpatialOutputWithCleanup(
        ctx,
        position,
      );

      // 1. Spatialized metallic bolt-rack / turret-lock clack
      const clackDuration = 0.09;
      const clackSrc = ctx.createBufferSource();
      clackSrc.buffer = getSharedWhiteNoiseBuffer(ctx);
      clackSrc.loop = true;

      const clackFilter = ctx.createBiquadFilter();
      clackFilter.type = "bandpass";
      clackFilter.frequency.setValueAtTime(2200, now);
      clackFilter.Q.setValueAtTime(3.2, now);

      const clackGain = ctx.createGain();
      clackGain.gain.setValueAtTime(0.55, now);
      clackGain.gain.exponentialRampToValueAtTime(0.001, now + clackDuration);

      clackSrc.connect(clackFilter);
      clackFilter.connect(clackGain);
      clackGain.connect(spatialOut);

      // 2. Subtle rising tension sting
      const stingDuration = 0.36;
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now + 0.04);
      osc.frequency.exponentialRampToValueAtTime(980, now + stingDuration);

      const stingFilter = ctx.createBiquadFilter();
      stingFilter.type = "bandpass";
      stingFilter.frequency.setValueAtTime(900, now + 0.04);
      stingFilter.Q.setValueAtTime(2.0, now + 0.04);

      const directGain = ctx.createGain();
      directGain.gain.setValueAtTime(0.001, now);
      directGain.gain.linearRampToValueAtTime(0.11, now + 0.08);
      directGain.gain.exponentialRampToValueAtTime(0.001, now + stingDuration);

      osc.connect(stingFilter);
      stingFilter.connect(directGain);
      directGain.connect(getMasterAudioDestination(ctx));
      directGain.connect(spatialOut);

      attachAutoCleanup(
        osc,
        [
          clackSrc,
          clackFilter,
          clackGain,
          osc,
          stingFilter,
          directGain,
          panner,
        ],
        true,
      );
      clackSrc.start(now, Math.random() * 1.4);
      clackSrc.stop(now + clackDuration);
      osc.start(now + 0.03);
      osc.stop(now + stingDuration + 0.02);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported yet:", error);
    }
  }

  /**
   * Subtle distant diesel engine rumble played 1.5s before a dynamic enemy
   * convoy rolls over a ridge or out of fog range.
   */
  public static playDistantArrivalRumble(position?: AudioPosition): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx)) return;
    if (!tryAcquireAudioVoice("arrival", 500, "normal")) return;

    try {
      const now = ctx.currentTime;
      const duration = 1.45;
      const { output: spatialOut, panner } = createSpatialOutputWithCleanup(
        ctx,
        position,
      );

      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(46, now);
      osc.frequency.linearRampToValueAtTime(64, now + duration * 0.7);
      osc.frequency.linearRampToValueAtTime(52, now + duration);

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(160, now);
      filter.frequency.linearRampToValueAtTime(240, now + duration * 0.65);
      filter.frequency.linearRampToValueAtTime(120, now + duration);
      filter.Q.setValueAtTime(1.5, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(spatialOut);

      // Light non-spatial floor so arrivals at 200-280 m remain audible cues
      const floorGain = ctx.createGain();
      floorGain.gain.setValueAtTime(0.28, now);
      gain.connect(floorGain);
      floorGain.connect(getMasterAudioDestination(ctx));

      attachAutoCleanup(osc, [osc, filter, gain, floorGain, panner], true);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported yet:", error);
    }
  }

  /**
   * Short metallic latch / wrench click played on salvage pickup collection.
   */
  public static playSalvagePickup(type: "ammo" | "repair"): void {
    const ctx = this.getContext();
    if (!isAudioContextRunning(ctx)) return;
    if (!tryAcquireAudioVoice("pickup", 100, "high")) return;

    try {
      const now = ctx.currentTime;
      const freqs = type === "ammo" ? [520, 780] : [640, 960];

      freqs.forEach((freq, idx) => {
        const start = now + idx * 0.055;
        const osc = ctx.createOscillator();
        osc.type = type === "ammo" ? "triangle" : "sine";
        osc.frequency.setValueAtTime(freq, start);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.18, start + 0.06);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.11, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.09);

        osc.connect(gain);
        gain.connect(getMasterAudioDestination(ctx));
        // Release the single acquired voice slot when the final tone ends
        attachAutoCleanup(osc, [osc, gain], idx === freqs.length - 1);
        osc.start(start);
        osc.stop(start + 0.1);
      });
    } catch (error) {
      releaseAudioVoice();
      console.warn("AudioContext blocked or not supported yet:", error);
    }
  }
}
