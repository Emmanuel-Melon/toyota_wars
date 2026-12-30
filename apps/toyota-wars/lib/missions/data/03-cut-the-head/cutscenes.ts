// apps/toyota-wars/lib/missions/data/03-cut-the-head/cutscenes.ts
import { createCutscene } from "@/lib/cutscenes/createCutscene";
import dialogueData from "@/data/missions/03-cut-the-head/dialogue.json";
import {
  CUT_THE_HEAD_RECON_IDS,
  CUT_THE_HEAD_ENGAGEMENT_IDS,
  CUT_THE_HEAD_DEBRIEF_IDS,
  CUT_THE_HEAD_OUTRO_IDS,
} from "./ids";
import { createDialogueResolver } from "@/lib/cutscenes/dialog.resolver";
import { createStandbySquad, relativeActor } from "@/lib/cutscenes/actors";
import { ALLY_PALETTES } from "@/lib/palettes";
import type { FlowCutsceneActor } from "@/lib/cutscenes/cutscene.types";
import { cutTheHeadShots } from "./camera";

const dialogue = createDialogueResolver({
  data: dialogueData,
});

const standbyActors = createStandbySquad();

/* ============================================================================
- Recon & Briefing
- Watchtower's trace points at one command vehicle. Drone marks the target.
- ========================================================================== */

export const briefingCutscene = createCutscene({
  id: CUT_THE_HEAD_RECON_IDS.briefing,
  title: "MISSION BRIEFING",
  shot: cutTheHeadShots.briefing,
  actors: standbyActors,
  dialogue: dialogue.beat("briefing"),
});

export const targetConfirmedCutscene = createCutscene({
  id: CUT_THE_HEAD_RECON_IDS.confirmation,
  title: "COMMAND VEHICLE SIGHTED",
  shot: cutTheHeadShots.confirmation,
  actors: standbyActors,
  dialogue: dialogue.beat("confirmation"),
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

export const warbandAdvanceCutscene = createCutscene({
  id: CUT_THE_HEAD_ENGAGEMENT_IDS.warbandAdvance,
  title: "WARBAND ADVANCING",
  shot: cutTheHeadShots.warbandAdvance,
  actors: warbandAdvanceActors,
  dialogue: [dialogue.line("engagement", "ch_warband_advance")],
});

export const commandWarningCutscene = createCutscene({
  id: CUT_THE_HEAD_ENGAGEMENT_IDS.commandWarning,
  title: "ENGAGE",
  shot: cutTheHeadShots.commandWarning,
  actors: standbyActors,
  dialogue: [dialogue.line("engagement", "ch_engage_01")],
});

/* ============================================================================
- Mission Completion
- Post-combat debrief: the jamming drops and a relay burst is intercepted.
- ========================================================================== */

export const missionCompleteCutscene = createCutscene({
  id: CUT_THE_HEAD_DEBRIEF_IDS.complete,
  title: "COMMAND SEVERED",
  caption: "Enemy commander destroyed. Intercepting relay burst.",
  shot: cutTheHeadShots.missionComplete,
  actors: standbyActors,
  dialogue: dialogue.beat("debrief"),
});

/* ============================================================================
- Extraction & Handoff
- Player regroups at the rally point; the next target is pointed out.
- Plays on mission success, then the campaign advances.
- ========================================================================== */

// Parked at the rally point (0, 210), facing the returning player (-z).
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

export const extractionCutscene = createCutscene({
  id: CUT_THE_HEAD_OUTRO_IDS.extraction,
  title: "RALLY POINT",
  shot: cutTheHeadShots.extraction,
  actors: extractionVehicles,
  dialogue: dialogue.beat("extraction"),
});

/** Canonical cutscene registration list. Add new cutscenes here so the flow
- registry can assert they are sequenced. */
export const cutTheHeadCutscenes = [
  briefingCutscene,
  targetConfirmedCutscene,
  warbandAdvanceCutscene,
  commandWarningCutscene,
  missionCompleteCutscene,
  extractionCutscene,
] as const;
