// apps/toyota-wars/lib/dialog/bark.resolver.ts
import type {
  RadioBarkPickOptions,
  RadioBarkSchema,
  ResolvedRadioBark,
  ResolvedSystemBark,
  SystemBarkCategory,
  SystemBarkPickOptions,
  SystemBarkSchema,
} from "./barks.types";

export function createBarkResolver<T extends RadioBarkSchema>(config: {
  data: T;
  globalCooldownMs?: number;
}) {
  type TriggerKey = keyof T["triggers"] & string;

  const globalCooldownMs = config.globalCooldownMs ?? 8000;
  let lastGlobalPlayedAt = 0;
  const lastTriggerPlayedAt = new Map<string, number>();
  const lastLineIdByTrigger = new Map<string, string>();

  return {
    pick<K extends TriggerKey>(
      trigger: K,
      options?: RadioBarkPickOptions,
    ): ResolvedRadioBark | null {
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

      const speakerFiltered = options?.availableSpeakerIds
        ? pool.filter((entry) =>
            options.availableSpeakerIds!.includes(entry.speakerId),
          )
        : pool;

      if (speakerFiltered.length === 0) return null;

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
        kind: "radio",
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

    reset() {
      lastGlobalPlayedAt = 0;
      lastTriggerPlayedAt.clear();
      lastLineIdByTrigger.clear();
    },
  };
}

export function createSystemBarkResolver<T extends SystemBarkSchema>(config: {
  data: T;
  globalCooldownMs?: number;
}) {
  type TriggerKey = keyof T["triggers"] & string;

  const globalCooldownMs = config.globalCooldownMs ?? 1500;
  let lastGlobalPlayedAt = 0;
  const lastTriggerPlayedAt = new Map<string, number>();
  const lastLineIdByTrigger = new Map<string, string>();

  return {
    pick<K extends TriggerKey>(
      trigger: K,
      options?: SystemBarkPickOptions,
    ): ResolvedSystemBark | null {
      if (options?.respectRadioBusy && options?.isRadioBusy) return null;

      const now = Date.now();
      const triggerCooldown = options?.cooldownMs ?? 4000;

      if (now - lastGlobalPlayedAt < globalCooldownMs) return null;
      if (now - (lastTriggerPlayedAt.get(trigger) ?? 0) < triggerCooldown) {
        return null;
      }

      if (options?.chance !== undefined && Math.random() > options.chance) {
        return null;
      }

      const pool = config.data.triggers[trigger];
      if (!pool || pool.length === 0) return null;

      const lastId = lastLineIdByTrigger.get(trigger);
      const nonRepeating =
        pool.length > 1 ? pool.filter((entry) => entry.id !== lastId) : pool;

      const chosen =
        nonRepeating[Math.floor(Math.random() * nonRepeating.length)];

      lastGlobalPlayedAt = now;
      lastTriggerPlayedAt.set(trigger, now);
      lastLineIdByTrigger.set(trigger, chosen.id);

      const audio =
        chosen.silent || !config.data.audioDir
          ? null
          : `${config.data.audioDir}/${chosen.id}.mp3`;

      const category: SystemBarkCategory =
        chosen.category === "prompt" ? "prompt" : "feedback";

      return {
        kind: "system",
        id: chosen.id,
        trigger,
        category,
        text: chosen.text,
        durationMs: chosen.durationMs,
        audio,
      };
    },

    reset() {
      lastGlobalPlayedAt = 0;
      lastTriggerPlayedAt.clear();
      lastLineIdByTrigger.clear();
    },
  };
}
