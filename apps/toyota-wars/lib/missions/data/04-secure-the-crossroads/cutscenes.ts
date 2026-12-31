// apps/toyota-wars/lib/missions/data/04-secure-the-crossroads/cutscenes.ts
import { createCutscene } from "@/lib/cutscenes/createCutscene";
import dialogueData from "@/data/missions/04-secure-the-crossroads/dialogue.json";
import {
  CROSSROADS_BRIEFING_IDS,
  CROSSROADS_ENGAGEMENT_IDS,
  CROSSROADS_DEBRIEF_IDS,
  CROSSROADS_OUTRO_IDS,
} from "./ids";
import { createDialogueResolver } from "@/lib/cutscenes/dialog.resolver";
import { secureTheCrossroadsShots } from "./camera";

const dialogue = createDialogueResolver({
  data: dialogueData,
});

/* ============================================================================
- Briefing & Squad Orders
- The enemy holds the junction. Player is told to command the Guard section.
- ========================================================================== */

export const briefingCutscene = createCutscene({
  id: CROSSROADS_BRIEFING_IDS.briefing,
  title: "MISSION BRIEFING",
  shot: secureTheCrossroadsShots.briefing,
  dialogue: dialogue.beat("briefing"),
});

/* ============================================================================
- Junction Taken & Counterattack
- The Guard section secures the junction; a counterattack closes in.
- ========================================================================== */

export const junctionTakenCutscene = createCutscene({
  id: CROSSROADS_ENGAGEMENT_IDS.junctionTaken,
  title: "JUNCTION SECURED",
  caption: "Counterattack inbound. Hold the crossroads.",
  shot: secureTheCrossroadsShots.junctionTaken,
  dialogue: dialogue.beat("engagement"),
});

/* ============================================================================
- Mission Completion
- Post-combat debrief: the depot was stocked long before the war began.
- ========================================================================== */

export const missionCompleteCutscene = createCutscene({
  id: CROSSROADS_DEBRIEF_IDS.complete,
  title: "CROSSROADS HELD",
  caption: "Junction secured. Enemy depot recovered intact.",
  shot: secureTheCrossroadsShots.missionComplete,
  dialogue: dialogue.beat("debrief"),
});

/* ============================================================================
- Extraction & Handoff
- Allied vehicles dig in at the junction beside the captured depot.
- Plays on mission success, then the campaign advances.
- ========================================================================== */

export const extractionCutscene = createCutscene({
  id: CROSSROADS_OUTRO_IDS.extraction,
  title: "THE CROSSROADS",
  durationMs: 4200,
  shot: secureTheCrossroadsShots.extraction,
  dialogue: dialogue.beat("extraction"),
});

/** Canonical cutscene registration list. Add new cutscenes here so the flow
- registry can assert they are sequenced. */
export const secureTheCrossroadsCutscenes = [
  briefingCutscene,
  junctionTakenCutscene,
  missionCompleteCutscene,
  extractionCutscene,
] as const;
