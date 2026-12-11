import { createCutscene } from "@/lib/cutscenes/createCutscene";
import {
  rel,
  onPlayer,
  atWorld,
  type CameraShotSpec,
} from "@/lib/mission-flow/camera/camera.types";
import dialogueData from "@/data/missions/04-secure-the-crossroads/dialogue.json";
import {
  CROSSROADS_BRIEFING_IDS,
  CROSSROADS_ENGAGEMENT_IDS,
  CROSSROADS_DEBRIEF_IDS,
  CROSSROADS_OUTRO_IDS,
} from "./ids";
import { createDialogueResolver } from "@/lib/cutscenes/dialogue";
import { createStandbySquad, relativeActor } from "@/lib/cutscenes/actors";
import { ALLY_PALETTES } from "@/lib/palettes";
import type { FlowCutsceneActor } from "@/lib/cutscenes/cutscene.types";

const line = createDialogueResolver({
  missionKey: "secure-the-crossroads",
  data: dialogueData,
  audioDir: "/audio/dialog/f04-secure-the-crossroads",
});

const standbyActors = createStandbySquad();

const chaseCamFrom = {
  position: rel(0, -9, 5.5),
  target: rel(0, 6, 1.2),
  fov: 58,
} as const;

/* ============================================================================
- Briefing & Squad Orders
- The enemy holds the junction. Player is told to command the Guard section.
- ========================================================================== */

const briefingShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(-14, -16, 9), target: onPlayer(2.2), fov: 48 },
};

export const briefingCutscene = createCutscene({
  id: CROSSROADS_BRIEFING_IDS.briefing,
  title: "MISSION BRIEFING",
  durationMs: 4200,
  shot: briefingShot,
  actors: standbyActors,
  dialogue: [
    line("sc_brief_01", 6200),
    line("sc_brief_02", 6200),
    line("sc_order_prompt", 5200),
    line("sc_advance_01", 6200),
  ],
});

/* ============================================================================
- Junction Taken & Counterattack
- The Guard section secures the junction; a counterattack closes in.
- ========================================================================== */

const counterattackActors = [
  relativeActor(
    "counterattack-1",
    "enemy",
    { side: 110, forward: -270 },
    { side: 75, forward: -180 },
  ),
  relativeActor(
    "counterattack-2",
    "enemy",
    { side: 135, forward: -290 },
    { side: 95, forward: -195 },
  ),
  relativeActor(
    "counterattack-3",
    "enemy",
    { side: 85, forward: -300 },
    { side: 55, forward: -205 },
  ),
  relativeActor(
    "counterattack-4",
    "enemy",
    { side: 160, forward: -260 },
    { side: 115, forward: -175 },
  ),
];

const junctionTakenShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(-16, -26, 12), target: rel(60, -170, 3), fov: 52 },
};

export const junctionTakenCutscene = createCutscene({
  id: CROSSROADS_ENGAGEMENT_IDS.junctionTaken,
  title: "JUNCTION SECURED",
  caption: "Counterattack inbound. Hold the crossroads.",
  durationMs: 5200,
  shot: junctionTakenShot,
  actors: counterattackActors,
  dialogue: [
    line("sc_captured_01", 5200),
    line("sc_captured_02", 5200),
    line("sc_captured_03", 5200),
  ],
});

/* ============================================================================
- Mission Completion
- Post-combat debrief: the depot was stocked long before the war began.
- ========================================================================== */

const missionCompleteShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(24, -30, 16), target: rel(40, -100, 3), fov: 54 },
};

export const missionCompleteCutscene = createCutscene({
  id: CROSSROADS_DEBRIEF_IDS.complete,
  title: "CROSSROADS HELD",
  caption: "Junction secured. Enemy depot recovered intact.",
  durationMs: 4200,
  shot: missionCompleteShot,
  actors: standbyActors,
  dialogue: [
    line("sc_post_01", 4200),
    line("sc_post_02", 7200),
    line("sc_post_03", 7200),
    line("sc_post_04", 6200),
  ],
});

/* ============================================================================
- Extraction & Handoff
- Allied vehicles dig in at the junction beside the captured depot.
- Plays on mission success, then the campaign advances.
- ========================================================================== */

// Parked at the crossroads (0, -120), facing north (-z) toward the track the
// counterattack used. Flip the headings if the models face the wrong way.
const extractionVehicles: FlowCutsceneActor[] = [
  {
    id: "extraction-vehicle-west",
    from: { at: "world", position: [-14, 0, -104] },
    to: { at: "world", position: [-14, 0, -104] },
    palette: "ally",
    heading: Math.PI,
    vehicle: { model: "land-cruiser", palette: ALLY_PALETTES.tan },
  },
  {
    id: "extraction-vehicle-east",
    from: { at: "world", position: [14, 0, -104] },
    to: { at: "world", position: [14, 0, -104] },
    palette: "ally",
    heading: Math.PI,
    vehicle: { model: "land-cruiser", palette: ALLY_PALETTES.terracotta },
  },
];

const extractionShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: {
    position: atWorld([20, 12, -60]),
    target: atWorld([42, 3, -150]),
    fov: 50,
  },
};

export const extractionCutscene = createCutscene({
  id: CROSSROADS_OUTRO_IDS.extraction,
  title: "THE CROSSROADS",
  durationMs: 4200,
  shot: extractionShot,
  actors: extractionVehicles,
  dialogue: [
    line("sc_extraction_01", 5200),
    line("sc_extraction_02", 6200),
  ],
});

/** Canonical cutscene registration list. Add new cutscenes here so the flow
 * registry can assert they are sequenced. */
export const secureTheCrossroadsCutscenes = [
  briefingCutscene,
  junctionTakenCutscene,
  missionCompleteCutscene,
  extractionCutscene,
] as const;