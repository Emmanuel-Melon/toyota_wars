// apps/toyota-wars/lib/audio/music.manager.ts
import * as THREE from "three";
import {
  getAudioContext,
  getMasterAudioDestination,
  getSharedAudioListener,
  installAudioUnlock,
} from "./audio.context";

export type MusicTrackKey = "combat" | "menu" | "roam" | "alert" | (string & {});

export interface MusicTrackConfig {
  /** Public URL to the audio asset (e.g. "/score/Desert%20Assault.m4a"). */
  url: string;
  /** Target steady-state gain in [0..1]; keep around 0.30–0.45 for SFX/VO headroom. */
  volume: number;
  /** Fade-in duration in seconds (default: 1.25s). */
  fadeInSec?: number;
  /** Fade-out duration in seconds before stopping (default: 2.5s). */
  fadeOutSec?: number;
  /** Loop seamlessly (default: true). */
  loop?: boolean;
  /** Optional start trim (sec) to avoid AAC/M4A encoder priming click at loop seam. */
  loopStartSec?: number;
  /** Optional end trim (sec) subtracted from buffer duration for clean loop boundary. */
  loopEndTrimSec?: number;
}

interface RegisteredTrack {
  config: Required<MusicTrackConfig>;
  buffer: AudioBuffer | null;
  loading: Promise<AudioBuffer | null> | null;
}

interface PlayingTrack {
  key: MusicTrackKey;
  source: AudioBufferSourceNode;
  gain: GainNode;
  stopTimer: ReturnType<typeof setTimeout> | null;
  fadingOut: boolean;
}

const DEFAULT_FADE_IN_SEC = 1.25;
const DEFAULT_FADE_OUT_SEC = 2.5;
const DIALOGUE_DUCK_GAIN = 0.68; // ~32% dip during radio/bark/cutscene dialogue
const DIALOGUE_DUCK_IN_SEC = 0.35;
const DIALOGUE_DUCK_OUT_SEC = 0.65;
const PAUSE_FADE_SEC = 0.35;
const ZERO_GAIN = 0.0001;

/**
 * Scalable score/music manager supporting named gameplay states ("combat",
 * "menu", "roam", "alert", ...), non-blocking async preloading via
 * `THREE.AudioLoader`, smooth Web Audio GainNode fades, dialogue ducking,
 * and pause / tab-visibility muting.
 */
export class MusicManager {
  private readonly tracks = new Map<MusicTrackKey, RegisteredTrack>();
  private readonly loader = new THREE.AudioLoader();

  private desiredState: MusicTrackKey | null = null;
  private active: PlayingTrack | null = null;
  private fadingOut = new Set<PlayingTrack>();

  // Separate bus gains so state fades, dialogue ducking, and pause/tab-hide never fight
  private duckGain: GainNode | null = null;
  private visibilityGain: GainNode | null = null;
  private busCtx: AudioContext | null = null;

  private ducked = false;
  private paused = false;
  private tabHidden = false;
  private unlockUnsub: (() => void) | null = null;

  register(key: MusicTrackKey, config: MusicTrackConfig): void {
    this.tracks.set(key, {
      config: {
        url: config.url,
        volume: config.volume,
        fadeInSec: config.fadeInSec ?? DEFAULT_FADE_IN_SEC,
        fadeOutSec: config.fadeOutSec ?? DEFAULT_FADE_OUT_SEC,
        loop: config.loop ?? true,
        loopStartSec: config.loopStartSec ?? 0.025,
        loopEndTrimSec: config.loopEndTrimSec ?? 0.025,
      },
      buffer: null,
      loading: null,
    });
  }

  /** Non-blocking async preload of a registered track into an AudioBuffer. */
  preload(key: MusicTrackKey): Promise<AudioBuffer | null> {
    if (typeof window === "undefined") return Promise.resolve(null);
    const entry = this.tracks.get(key);
    if (!entry) return Promise.resolve(null);
    if (entry.buffer) return Promise.resolve(entry.buffer);
    if (entry.loading) return entry.loading;

    // Ensure shared AudioContext & listener exist before AudioLoader decodes
    getSharedAudioListener();

    entry.loading = new Promise<AudioBuffer | null>((resolve) => {
      this.loader.load(
        entry.config.url,
        (buffer) => {
          entry.buffer = buffer;
          entry.loading = null;
          // If this state is already desired, fade it in now
          if (this.desiredState === key) {
            this.syncPlayback();
          }
          resolve(buffer);
        },
        undefined,
        () => {
          entry.loading = null;
          resolve(null);
        },
      );
    });
    return entry.loading;
  }

  preloadAll(): void {
    for (const key of this.tracks.keys()) {
      void this.preload(key);
    }
  }

  getState(): MusicTrackKey | null {
    return this.desiredState;
  }

  /** Transition to a registered music state (or `null` to fade to silence). */
  setState(next: MusicTrackKey | null): void {
    if (next === this.desiredState && this.active?.key === next && !this.active?.fadingOut) {
      return;
    }
    this.desiredState = next;
    if (next && this.tracks.has(next)) {
      void this.preload(next);
    }
    this.ensureUnlockHook();
    this.syncPlayback();
  }

  /** Smoothly dips music gain by ~32% during voice/radio/cutscene dialogue. */
  setDucked(ducked: boolean): void {
    if (this.ducked === ducked) return;
    this.ducked = ducked;
    this.applyDuckGain();
  }

  /** Smoothly mutes/restores music when gameplay is paused. */
  setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    this.applyVisibilityGain();
  }

  /** Smoothly mutes/restores music when browser tab is backgrounded. */
  setTabHidden(hidden: boolean): void {
    if (this.tabHidden === hidden) return;
    this.tabHidden = hidden;
    this.applyVisibilityGain();
  }

  /** Fade out everything cleanly (e.g. returning to menu). */
  stop(fadeOutSec?: number): void {
    this.desiredState = null;
    if (this.active) {
      this.fadeOutTrack(this.active, fadeOutSec);
      this.active = null;
    }
  }

  private ensureUnlockHook(): void {
    if (this.unlockUnsub) return;
    this.unlockUnsub = installAudioUnlock(() => {
      this.syncPlayback();
    });
  }

  private ensureBus(ctx: AudioContext): GainNode {
    if (this.busCtx === ctx && this.duckGain && this.visibilityGain) {
      return this.duckGain;
    }
    this.busCtx = ctx;
    const master = getMasterAudioDestination(ctx);

    this.visibilityGain = ctx.createGain();
    this.visibilityGain.gain.value =
      this.paused || this.tabHidden ? ZERO_GAIN : 1.0;
    this.visibilityGain.connect(master);

    this.duckGain = ctx.createGain();
    this.duckGain.gain.value = this.ducked ? DIALOGUE_DUCK_GAIN : 1.0;
    this.duckGain.connect(this.visibilityGain);

    return this.duckGain;
  }

  private applyDuckGain(): void {
    const ctx = this.busCtx;
    const node = this.duckGain;
    if (!ctx || !node) return;

    const now = ctx.currentTime;
    const target = this.ducked ? DIALOGUE_DUCK_GAIN : 1.0;
    const duration = this.ducked ? DIALOGUE_DUCK_IN_SEC : DIALOGUE_DUCK_OUT_SEC;
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(Math.max(ZERO_GAIN, node.gain.value), now);
    node.gain.linearRampToValueAtTime(target, now + duration);
  }

  private applyVisibilityGain(): void {
    const ctx = this.busCtx;
    const node = this.visibilityGain;
    if (!ctx || !node) return;

    const now = ctx.currentTime;
    const muted = this.paused || this.tabHidden;
    const target = muted ? ZERO_GAIN : 1.0;
    const duration = this.tabHidden ? 0.12 : PAUSE_FADE_SEC;
    node.gain.cancelScheduledValues(now);
    node.gain.setValueAtTime(Math.max(ZERO_GAIN, node.gain.value), now);
    node.gain.linearRampToValueAtTime(target, now + duration);
  }

  private syncPlayback(): void {
    const desired = this.desiredState;

    // Fade out active track if switching away or going silent
    if (this.active && this.active.key !== desired) {
      this.fadeOutTrack(this.active);
      this.active = null;
    }

    if (!desired) return;

    // If desired track is already active, ensure it's ramped to target volume
    if (this.active && this.active.key === desired) {
      return;
    }

    // Reclaim an already-playing instance of `desired` if it's currently mid-fade-out
    for (const fading of this.fadingOut) {
      if (fading.key === desired) {
        this.fadingOut.delete(fading);
        if (fading.stopTimer !== null) {
          clearTimeout(fading.stopTimer);
          fading.stopTimer = null;
        }
        fading.fadingOut = false;
        this.active = fading;
        const entry = this.tracks.get(desired);
        const ctx = getAudioContext();
        if (entry && ctx) {
          const now = ctx.currentTime;
          fading.gain.gain.cancelScheduledValues(now);
          fading.gain.gain.setValueAtTime(
            Math.max(ZERO_GAIN, fading.gain.gain.value),
            now,
          );
          fading.gain.gain.linearRampToValueAtTime(
            entry.config.volume,
            now + entry.config.fadeInSec,
          );
        }
        return;
      }
    }

    const entry = this.tracks.get(desired);
    if (!entry || !entry.buffer) return;

    const ctx = getAudioContext();
    if (!ctx || ctx.state !== "running") return;

    const bus = this.ensureBus(ctx);
    const gain = ctx.createGain();
    const now = ctx.currentTime;
    gain.gain.setValueAtTime(ZERO_GAIN, now);
    gain.gain.linearRampToValueAtTime(
      entry.config.volume,
      now + entry.config.fadeInSec,
    );
    gain.connect(bus);

    const source = ctx.createBufferSource();
    source.buffer = entry.buffer;
    source.loop = entry.config.loop;

    if (entry.config.loop && entry.buffer.duration > 0.25) {
      const start = Math.min(entry.config.loopStartSec, entry.buffer.duration * 0.1);
      const end = Math.max(
        start + 0.1,
        entry.buffer.duration - entry.config.loopEndTrimSec,
      );
      source.loopStart = start;
      source.loopEnd = end;
      source.start(now, start);
    } else {
      source.start(now);
    }

    source.connect(gain);

    const playing: PlayingTrack = {
      key: desired,
      source,
      gain,
      stopTimer: null,
      fadingOut: false,
    };

    source.onended = () => {
      if (this.active === playing) this.active = null;
      this.fadingOut.delete(playing);
      if (playing.stopTimer !== null) clearTimeout(playing.stopTimer);
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // already disconnected
      }
    };

    this.active = playing;
  }

  private fadeOutTrack(track: PlayingTrack, overrideFadeOutSec?: number): void {
    const entry = this.tracks.get(track.key);
    const fadeSec =
      overrideFadeOutSec ?? entry?.config.fadeOutSec ?? DEFAULT_FADE_OUT_SEC;

    track.fadingOut = true;
    this.fadingOut.add(track);

    const ctx = getAudioContext();
    if (ctx && ctx.state === "running") {
      const now = ctx.currentTime;
      track.gain.gain.cancelScheduledValues(now);
      track.gain.gain.setValueAtTime(
        Math.max(ZERO_GAIN, track.gain.gain.value),
        now,
      );
      track.gain.gain.linearRampToValueAtTime(ZERO_GAIN, now + fadeSec);
    }

    if (track.stopTimer !== null) clearTimeout(track.stopTimer);
    track.stopTimer = setTimeout(() => {
      track.stopTimer = null;
      this.fadingOut.delete(track);
      try {
        track.source.stop();
        track.source.disconnect();
        track.gain.disconnect();
      } catch {
        // already stopped
      }
    }, Math.ceil(fadeSec * 1000) + 80);
  }
}

export const musicManager = new MusicManager();

// Pre-register the combat score track (add menu/roam/alert tracks here later)
musicManager.register("combat", {
  url: "/score/Desert%20Assault.m4a",
  volume: 0.36,
  fadeInSec: 1.25,
  fadeOutSec: 2.5,
  loop: true,
  loopStartSec: 0.025,
  loopEndTrimSec: 0.025,
});
