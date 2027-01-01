// apps/toyota-wars/lib/dialog/banter.resolver.ts
import type {
  ResolvedBanterStep,
  SquadBanterContext,
  SquadBanterSchema,
} from "./barks.types";

const DEFAULT_PAUSE_AFTER_MS = 450;

export function createBanterResolver(data: SquadBanterSchema) {
  const playedIds = new Set<string>();
  let lastExchangeId: string | null = null;

  return {
    pick(options: {
      context: Exclude<SquadBanterContext, "any">;
      availableSpeakerIds: readonly string[];
    }): ResolvedBanterStep[] | null {
      const availableSet = new Set(options.availableSpeakerIds);
      if (availableSet.size < 2) return null;

      const eligible = data.exchanges.filter((exchange) => {
        if (
          exchange.context !== "any" &&
          exchange.context !== options.context
        ) {
          return false;
        }
        return exchange.requiredSpeakerIds.every((id) => availableSet.has(id));
      });

      if (eligible.length === 0) return null;

      let pool = eligible.filter((exchange) => !playedIds.has(exchange.id));
      if (pool.length === 0) {
        // Every eligible exchange has played once; reset eligible history except the most recent one.
        for (const exchange of eligible) playedIds.delete(exchange.id);
        pool =
          eligible.length > 1
            ? eligible.filter((exchange) => exchange.id !== lastExchangeId)
            : eligible;
      }

      const chosen = pool[Math.floor(Math.random() * pool.length)];
      if (!chosen || chosen.lines.length === 0) return null;

      playedIds.add(chosen.id);
      lastExchangeId = chosen.id;

      return chosen.lines.map((line) => {
        const speaker = data.speakers[line.speakerId];
        return {
          bark: {
            kind: "radio",
            id: line.id,
            trigger: `banter:${chosen.id}`,
            speakerId: line.speakerId,
            speaker: speaker?.name ?? line.speakerId,
            callsign: speaker?.callsign ?? line.speakerId,
            channel: speaker?.channel === "command" ? "command" : "ally",
            text: line.text,
            durationMs: line.durationMs,
            audio: data.audioDir ? `${data.audioDir}/${line.id}.mp3` : null,
            isBanter: true,
          },
          pauseAfterMs: line.pauseAfterMs ?? DEFAULT_PAUSE_AFTER_MS,
        };
      });
    },

    reset() {
      playedIds.clear();
      lastExchangeId = null;
    },
  };
}
