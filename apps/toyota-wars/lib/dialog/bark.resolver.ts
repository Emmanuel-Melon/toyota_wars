// apps/toyota-wars/lib/dialog/bark.resolver.ts
import type { RadioChannel } from "@/lib/radio/radio.types";

type BarkEntry = {
  readonly id: string;
  readonly speakerId: string;
  readonly text: string;
  readonly durationMs: number;
};

type BarkSpeaker = {
  readonly name: string;
  readonly callsign: string;
  // JSON imports widen literals to string; narrowed to RadioChannel on resolve.
  readonly channel: string;
};

type BarkSchema = {
  readonly audioDir: string;
  readonly speakers: Record<string, BarkSpeaker>;
  readonly triggers: Record<string, readonly BarkEntry[]>;
};

export type ResolvedBark = {
  id: string;
  trigger: string;
  speakerId: string;
  speaker: string;
  callsign: string;
  channel: RadioChannel;
  text: string;
  durationMs: number;
  audio: string;
};

export function createBarkResolver<T extends BarkSchema>(config: {
  data: T;
  globalCooldownMs?: number;
}) {
  type TriggerKey = keyof T["triggers"] & string;

  const globalCooldownMs = config.globalCooldownMs ?? 8000;
  let lastGlobalPlayedAt = 0;
  const lastTriggerPlayedAt = new Map<string, number>();
  const lastLineIdByTrigger = new Map<string, string>();

  return {
    /**
     * Picks a random eligible bark for a gameplay trigger and returns it
     * if cooldowns and filters pass; returns null if suppressed.
     */
    pick<K extends TriggerKey>(
      trigger: K,
      options?: {
        cooldownMs?: number;
        chance?: number; // e.g., 0.4 = 40% chance to speak when triggered
        availableSpeakerIds?: readonly string[];
        isRadioBusy?: boolean;
      },
    ): ResolvedBark | null {
      if (options?.isRadioBusy) return null;

      const now = Date.now();
      const triggerCooldown = options?.cooldownMs ?? 15000;

      if (now - lastGlobalPlayedAt < globalCooldownMs) return null;
      if (now - (lastTriggerPlayedAt.get(trigger) ?? 0) < triggerCooldown) {
        return null;
      }

      if (options?.chance !== undefined && Math.random() > options.chance) {
        return null;
      }

      const pool = config.data.triggers[trigger];
      if (!pool || pool.length === 0) return null;

      // Filter by alive/present speakers if provided
      const speakerFiltered = options?.availableSpeakerIds
        ? pool.filter((entry) =>
            options.availableSpeakerIds!.includes(entry.speakerId),
          )
        : pool;

      if (speakerFiltered.length === 0) return null;

      // Avoid repeating the last line used for this trigger when alternatives exist
      const lastId = lastLineIdByTrigger.get(trigger);
      const nonRepeating =
        speakerFiltered.length > 1
          ? speakerFiltered.filter((entry) => entry.id !== lastId)
          : speakerFiltered;

      const chosen =
        nonRepeating[Math.floor(Math.random() * nonRepeating.length)];

      lastGlobalPlayedAt = now;
      lastTriggerPlayedAt.set(trigger, now);
      lastLineIdByTrigger.set(trigger, chosen.id);

      const speaker = config.data.speakers[chosen.speakerId];

      return {
        id: chosen.id,
        trigger,
        speakerId: chosen.speakerId,
        speaker: speaker?.name ?? chosen.speakerId,
        callsign: speaker?.callsign ?? chosen.speakerId,
        channel: speaker?.channel === "command" ? "command" : "ally",
        text: chosen.text,
        durationMs: chosen.durationMs,
        audio: `${config.data.audioDir}/${chosen.id}.mp3`,
      };
    },

    /** Clears all cooldown/no-repeat state (e.g. on mission restart). */
    reset() {
      lastGlobalPlayedAt = 0;
      lastTriggerPlayedAt.clear();
      lastLineIdByTrigger.clear();
    },
  };
}
