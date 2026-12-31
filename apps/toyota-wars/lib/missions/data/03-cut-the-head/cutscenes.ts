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
import { cutTheHeadShots } from "./camera";

const dialogue = createDialogueResolver({
  data: dialogueData,
});

/* ============================================================================
- Recon & Briefing
- Watchtower's trace points at one command vehicle. Drone marks the target.
- ========================================================================== */

export const briefingCutscene = createCutscene({
  id: CUT_THE_HEAD_RECON_IDS.briefing,
  title: "MISSION BRIEFING",
  shot: cutTheHeadShots.briefing,
  dialogue: dialogue.beat("briefing"),
});

export const targetConfirmedCutscene = createCutscene({
  id: CUT_THE_HEAD_RECON_IDS.confirmation,
  title: "COMMAND VEHICLE SIGHTED",
  shot: cutTheHeadShots.confirmation,
  dialogue: dialogue.beat("confirmation"),
});

/* ============================================================================
- Warband Advance & Engagement
- The warband moves on the player; command orders the strike on the heavy.
- ========================================================================== */

export const warbandAdvanceCutscene = createCutscene({
  id: CUT_THE_HEAD_ENGAGEMENT_IDS.warbandAdvance,
  title: "WARBAND ADVANCING",
  shot: cutTheHeadShots.warbandAdvance,
  dialogue: [dialogue.line("engagement", "ch_warband_advance")],
});

export const commandWarningCutscene = createCutscene({
  id: CUT_THE_HEAD_ENGAGEMENT_IDS.commandWarning,
  title: "ENGAGE",
  shot: cutTheHeadShots.commandWarning,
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
  dialogue: dialogue.beat("debrief"),
});

/* ============================================================================
- Extraction & Handoff
- Player regroups at the rally point; the next target is pointed out.
- Plays on mission success, then the campaign advances.
- ========================================================================== */

export const extractionCutscene = createCutscene({
  id: CUT_THE_HEAD_OUTRO_IDS.extraction,
  title: "RALLY POINT",
  shot: cutTheHeadShots.extraction,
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
