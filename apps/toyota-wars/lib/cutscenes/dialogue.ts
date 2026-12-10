// apps/toyota-wars/lib/cutscenes/dialogue.ts
export type DialogueLine = {
  id: string;
  speaker: string;
  text: string;
  durationMs?: number;
  audio?: string;
};

export type DialogueFile = {
  speakers: Record<string, string>;
  lines: Record<string, { speakerId: string; text: string }>;
};

export function createDialogueResolver(options: {
  missionKey: string;
  data: DialogueFile;
  audioDir: string;
  defaultDurationMs?: number;
}) {
  const { missionKey, data, audioDir, defaultDurationMs = 4200 } = options;

  return (id: string, durationMs = defaultDurationMs): DialogueLine => {
    const entry = data.lines[id];
    if (!entry) {
      throw new Error(`[${missionKey}] Missing dialogue line "${id}"`);
    }
    return {
      id,
      speaker: data.speakers[entry.speakerId] ?? entry.speakerId,
      text: entry.text,
      durationMs,
      audio: `${audioDir}/${id}.mp3`,
    };
  };
}