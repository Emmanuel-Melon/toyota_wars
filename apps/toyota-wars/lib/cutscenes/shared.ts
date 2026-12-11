// apps/toyota-wars/lib/cutscenes/shared.ts
import {
  rel,
  onPlayer,
  type CameraShotSpec,
} from "@/lib/mission-flow/camera/camera.types";
import type { FlowCutsceneActor } from "@/lib/cutscenes/cutscene.types";
import dialogueData from "@/data/missions/01-first-contact/dialogue.json";

export type DialogueLine = {
  id: string;
  speaker: string;
  text: string;
  durationMs?: number;
  audio?: string;
};

type DialogueFile = {
  speakers: Record<string, string>;
  lines: Record<string, { speakerId: string; text: string }>;
};

const dialogue = dialogueData as DialogueFile;
const DIALOGUE_AUDIO_DIR = "/audio/dialog/f01-first-contact";

export const line = (id: string, durationMs = 4200): DialogueLine => {
  const entry = dialogue.lines[id];
  if (!entry) throw new Error(`[first-contact] Missing dialogue line "${id}"`);
  return {
    id,
    speaker: dialogue.speakers[entry.speakerId] ?? entry.speakerId,
    text: entry.text,
    durationMs,
    audio: `${DIALOGUE_AUDIO_DIR}/${id}.mp3`,
  };
};

export const allyRunner = (
  id: string,
  fromSide: number,
  fromForward: number,
  toSide: number,
  toForward: number,
): FlowCutsceneActor => ({
  id,
  from: { at: "relative", side: fromSide, forward: fromForward },
  to: { at: "relative", side: toSide, forward: toForward },
  palette: "ally",
});

export const standbyActors: FlowCutsceneActor[] = [
  allyRunner("standby-1", -18, 18, -12, 6),
  allyRunner("standby-2", -22, 24, -16, 10),
  allyRunner("standby-3", 18, 20, 12, 8),
];

export { rel, onPlayer, type CameraShotSpec, type FlowCutsceneActor };