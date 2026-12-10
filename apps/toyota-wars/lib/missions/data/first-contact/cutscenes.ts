import { createCutscene } from "@/lib/mission-flow/cutscene/createCutscene";
import {
  rel,
  onPlayer,
  type CameraShotSpec,
} from "@/lib/mission-flow/camera/camera.types";
import type { FlowCutsceneActor } from "@/lib/mission-flow/mission-flow.types";
import dialogueData from "@/data/dialogue/01-first-contact.json";
import {
  FIRST_CONTACT_BRIEFING_ID,
  FIRST_CONTACT_CONFIRMATION_ID,
  FIRST_CONTACT_ENEMY_APPROACH_ID,
  FIRST_CONTACT_COMMAND_WARNING_ID,
} from "./ids";

type DialogueLine = {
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

const line = (id: string, durationMs = 4200): DialogueLine => {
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

const allyRunner = (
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

const standbyActors: FlowCutsceneActor[] = [
  allyRunner("standby-1", -18, 18, -12, 6),
  allyRunner("standby-2", -22, 24, -16, 10),
  allyRunner("standby-3", 18, 20, 12, 8),
];

const briefingShot: CameraShotSpec = {
  from: {
    position: rel(-42, -32, 20),
    target: rel(-8, 10, 2),
    fov: 58,
  },
  to: {
    position: rel(-14, -16, 9),
    target: onPlayer(2.2),
    fov: 48,
  },
};

const confirmationShot: CameraShotSpec = {
  from: {
    position: rel(26, -34, 16),
    target: rel(0, -120, 4),
    fov: 56,
  },
  to: {
    position: rel(10, -14, 8),
    target: onPlayer(2.2),
    fov: 48,
  },
};

const enemyApproachActors: FlowCutsceneActor[] = [
  {
    id: "enemy-approach-1",
    from: { at: "relative", side: -24, forward: -210 },
    to: { at: "relative", side: -18, forward: -120 },
    palette: "enemy",
  },
  {
    id: "enemy-approach-2",
    from: { at: "relative", side: 0, forward: -240 },
    to: { at: "relative", side: 0, forward: -140 },
    palette: "enemy",
  },
  {
    id: "enemy-approach-3",
    from: { at: "relative", side: 24, forward: -210 },
    to: { at: "relative", side: 18, forward: -120 },
    palette: "enemy",
  },
];

const enemyApproachShot: CameraShotSpec = {
  from: {
    position: rel(34, -70, 24),
    target: rel(0, -170, 3),
    fov: 60,
  },
  to: {
    position: rel(18, -28, 11),
    target: rel(0, -120, 3),
    fov: 50,
  },
};

const commandWarningShot: CameraShotSpec = {
  from: {
    position: rel(-20, -24, 10),
    target: onPlayer(2.2),
    fov: 52,
  },
  to: {
    position: rel(-10, -14, 7),
    target: onPlayer(2.2),
    fov: 46,
  },
};

export const briefingCutscene = createCutscene({
  id: FIRST_CONTACT_BRIEFING_ID,
  title: "MISSION BRIEFING",
  durationMs: 4200,
  shot: briefingShot,
  actors: standbyActors,
  dialogue: [line("fc_brief_01", 6200), line("fc_drone_prompt", 4200)],
});

export const coordinatesConfirmedCutscene = createCutscene({
  id: FIRST_CONTACT_CONFIRMATION_ID,
  title: "COORDINATES RECEIVED",
  durationMs: 4200,
  shot: confirmationShot,
  actors: standbyActors,
  dialogue: [
    line("fc_scout_spotted", 4200),
    line("fc_scout_confirmed", 4200),
    line("fc_coordinates_received", 4200),
  ],
});

export const enemyApproachCutscene = createCutscene({
  id: FIRST_CONTACT_ENEMY_APPROACH_ID,
  title: "HOSTILE MOVEMENT",
  durationMs: 5200,
  shot: enemyApproachShot,
  actors: enemyApproachActors,
  dialogue: [line("fc_enemy_approach", 5200)],
});

export const commandWarningCutscene = createCutscene({
  id: FIRST_CONTACT_COMMAND_WARNING_ID,
  title: "ENGAGE",
  durationMs: 3200,
  shot: commandWarningShot,
  actors: standbyActors,
});
