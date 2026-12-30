// apps/toyota-wars/lib/cutscenes/dialog.resolver.ts
type DialogueEntry = {
  readonly id: string;
  readonly speakerId: string;
  readonly text: string;
  readonly durationMs: number;
};

type MissionDialogueSchema = {
  readonly missionId: string;
  readonly audioDir: string;
  readonly speakers: Record<string, string>;
  readonly beats: Record<string, readonly DialogueEntry[]>;
};

export function createDialogueResolver<
  T extends MissionDialogueSchema,
>(config: { data: T }) {
  type BeatKey = keyof T["beats"] & string;
  type LineIdForBeat<B extends BeatKey> = T["beats"][B][number]["id"];

  const toResolvedLine = (entry: DialogueEntry) => ({
    id: entry.id,
    speaker: config.data.speakers[entry.speakerId] ?? entry.speakerId,
    text: entry.text,
    durationMs: entry.durationMs,
    audio: `${config.data.audioDir}/${entry.id}.mp3`,
  });

  return {
    /** Resolves ALL lines in a beat in exact array order */
    beat<B extends BeatKey>(beatKey: B) {
      return config.data.beats[beatKey].map(toResolvedLine);
    },

    /** Resolves ONE specific line within a beat (with strict autocomplete on both args) */
    line<B extends BeatKey>(beatKey: B, lineId: LineIdForBeat<B>) {
      const entry = config.data.beats[beatKey].find((l) => l.id === lineId);
      if (!entry)
        throw new Error(`Missing line "${lineId}" in beat "${beatKey}"`);
      return toResolvedLine(entry);
    },
  };
}
