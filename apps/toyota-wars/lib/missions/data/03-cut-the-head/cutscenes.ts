import { createCutscene } from "@/lib/cutscenes/createCutscene";
import {
  rel,
  onPlayer,
  atWorld,
  type CameraShotSpec,
} from "@/lib/mission-flow/camera/camera.types";
import dialogueData from "@/data/missions/03-cut-the-head/dialogue.json";
import {
  CUT_THE_HEAD_RECON_IDS,
  CUT_THE_HEAD_ENGAGEMENT_IDS,
  CUT_THE_HEAD_DEBRIEF_IDS,
  CUT_THE_HEAD_OUTRO_IDS,
} from "./ids";
import { createDialogueResolver } from "@/lib/cutscenes/dialogue";
import { createStandbySquad, relativeActor } from "@/lib/cutscenes/actors";
import { ALLY_PALETTES } from "@/lib/palettes";
import type { FlowCutsceneActor } from "@/lib/cutscenes/cutscene.types";

const line = createDialogueResolver({
  missionKey: "cut-the-head",
  data: dialogueData,
  audioDir: "/audio/dialog/f03-cut-the-head",
});

const standbyActors = createStandbySquad();

const chaseCamFrom = {
  position: rel(0, -9, 5.5),
  target: rel(0, 6, 1.2),
  fov: 58,
} as const;

/* ============================================================================
- Recon & Briefing
- Watchtower's trace points at one command vehicle. Drone marks the target.
- ========================================================================== */

const briefingShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(-14, -16, 9), target: onPlayer(2.2), fov: 48 },
};

export const briefingCutscene = createCutscene({
  id: CUT_THE_HEAD_RECON_IDS.briefing,
  title: "MISSION BRIEFING",
  durationMs: 4200,
  shot: briefingShot,
  actors: standbyActors,
  dialogue: [
    line("ch_brief_01", 6200),
    line("ch_brief_02", 6200),
    line("ch_drone_prompt", 6200),
  ],
});

const confirmationShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(10, -14, 8), target: onPlayer(2.2), fov: 48 },
};

export const targetConfirmedCutscene = createCutscene({
  id: CUT_THE_HEAD_RECON_IDS.confirmation,
  title: "COMMAND VEHICLE MARKED",
  durationMs: 4200,
  shot: confirmationShot,
  actors: standbyActors,
  dialogue: [
    line("ch_leader_spotted", 4200),
    line("ch_target_confirmed", 6200),
  ],
});

/* ============================================================================
- Warband Advance & Engagement
- The warband moves on the player; command orders the strike on the heavy.
- ========================================================================== */

const warbandAdvanceActors = [
  relativeActor(
    "warband-advance-1",
    "enemy",
    { side: -50, forward: -230 },
    { side: -40, forward: -130 },
  ),
  relativeActor(
    "warband-advance-2",
    "enemy",
    { side: -24, forward: -250 },
    { side: -20, forward: -145 },
  ),
  relativeActor(
    "warband-advance-3",
    "enemy",
    { side: 0, forward: -270 },
    { side: 0, forward: -160 },
  ),
  relativeActor(
    "warband-advance-4",
    "enemy",
    { side: 24, forward: -250 },
    { side: 20, forward: -145 },
  ),
  relativeActor(
    "warband-advance-5",
    "enemy",
    { side: 50, forward: -230 },
    { side: 40, forward: -130 },
  ),
];

const warbandAdvanceShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(20, -30, 12), target: rel(0, -140, 3), fov: 52 },
};

export const warbandAdvanceCutscene = createCutscene({
  id: CUT_THE_HEAD_ENGAGEMENT_IDS.warbandAdvance,
  title: "WARBAND ADVANCING",
  durationMs: 5200,
  shot: warbandAdvanceShot,
  actors: warbandAdvanceActors,
  dialogue: [line("ch_warband_advance", 4400)],
});

const commandWarningShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(-10, -14, 7), target: onPlayer(2.2), fov: 46 },
};

export const commandWarningCutscene = createCutscene({
  id: CUT_THE_HEAD_ENGAGEMENT_IDS.commandWarning,
  title: "ENGAGE",
  durationMs: 3600,
  shot: commandWarningShot,
  actors: standbyActors,
  dialogue: [line("ch_engage_01", 5400)],
});

/* ============================================================================
- Mission Completion
- Post-combat debrief: the jamming drops and a relay burst is intercepted.
- ========================================================================== */

const missionCompleteShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(24, -42, 22), target: rel(0, -130, 3), fov: 58 },
};

export const missionCompleteCutscene = createCutscene({
  id: CUT_THE_HEAD_DEBRIEF_IDS.complete,
  title: "COMMAND SEVERED",
  caption: "Enemy commander destroyed. Intercepting relay burst.",
  durationMs: 4200,
  shot: missionCompleteShot,
  actors: standbyActors,
  dialogue: [
    line("ch_post_01", 5200),
    line("ch_post_02", 8200),
    line("ch_post_03", 6200),
  ],
});

/* ============================================================================
- Extraction & Handoff
- Player regroups at the rally point; the next target is pointed out.
- Plays on mission success, then the campaign advances.
- ========================================================================== */

// Parked at the rally point (0, 240), facing the returning player (-z).
const extractionVehicles: FlowCutsceneActor[] = [
  {
    id: "extraction-vehicle-west",
    from: { at: "world", position: [-16, 0, 228] },
    to: { at: "world", position: [-16, 0, 228] },
    palette: "ally",
    heading: Math.PI,
    vehicle: { model: "land-cruiser", palette: ALLY_PALETTES.tan },
  },
  {
    id: "extraction-vehicle-east",
    from: { at: "world", position: [16, 0, 228] },
    to: { at: "world", position: [16, 0, 228] },
    palette: "ally",
    heading: Math.PI,
    vehicle: { model: "land-cruiser", palette: ALLY_PALETTES.terracotta },
  },
];

const extractionShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: {
    position: atWorld([34, 14, 288]),
    target: atWorld([0, 2, 232]),
    fov: 50,
  },
};

export const extractionCutscene = createCutscene({
  id: CUT_THE_HEAD_OUTRO_IDS.extraction,
  title: "RALLY POINT",
  durationMs: 4200,
  shot: extractionShot,
  actors: extractionVehicles,
  dialogue: [
    line("ch_extraction_01", 5200),
    line("ch_extraction_02", 6200),
  ],
});

/** Canonical cutscene registration list. Add new cutscenes here so the flow
 * registry can assert they are sequenced. */
export const cutTheHeadCutscenes = [
  briefingCutscene,
  targetConfirmedCutscene,
  warbandAdvanceCutscene,
  commandWarningCutscene,
  missionCompleteCutscene,
  extractionCutscene,
] as const;