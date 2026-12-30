// apps/toyota-wars/lib/missions/data/02-hold-the-line/cutscenes.ts
import { createCutscene } from "@/lib/cutscenes/createCutscene";
import dialogueData from "@/data/missions/02-hold-the-line/dialogue.json";
import { createDialogueResolver } from "@/lib/cutscenes/dialog.resolver";
import { createStandbySquad } from "@/lib/cutscenes/actors";
import {
  FLANK_CUTSCENE_ID,
  HOLD_THE_LINE_BRIEFING_IDS,
  HOLD_THE_LINE_DEBRIEF_IDS,
} from "./ids";
import { holdTheLineShots } from "./camera";

const dialogue = createDialogueResolver({
  data: dialogueData,
});

const standbyActors = createStandbySquad();

/* ============================================================================
- Mission Briefing
- The southern scout line has gone silent; the band is saturated.
- ========================================================================== */

export const briefingCutscene = createCutscene({
  id: HOLD_THE_LINE_BRIEFING_IDS.briefing,
  title: "MISSION BRIEFING",
  shot: holdTheLineShots.briefing,
  actors: standbyActors,
  dialogue: dialogue.beat("briefing"),
});

/* ============================================================================
- Flanking Fire
- Type 63 support opens fire from the left flank as the waves arrive.
- Opens on the gameplay chase camera, then sweeps out to the flank view.
- ========================================================================== */

export const flankCutscene = createCutscene({
  id: FLANK_CUTSCENE_ID,
  title: "FLANKING FIRE",
  caption: "Type 63 support is opening fire from the left flank.",
  shot: holdTheLineShots.flank,
  dialogue: dialogue.beat("engagement"),
});

/* ============================================================================
- Mission Completion
- Post-combat debrief: the last hull carried no markings anyone recognizes.
- ========================================================================== */

export const missionCompleteCutscene = createCutscene({
  id: HOLD_THE_LINE_DEBRIEF_IDS.complete,
  title: "LINE HELD",
  caption: "Waves repelled. Debriefing the last contact.",
  shot: holdTheLineShots.missionComplete,
  actors: standbyActors,
  dialogue: dialogue.beat("debrief"),
});

/** Canonical cutscene registration list. Add new cutscenes here so the flow
- registry can assert they are sequenced. */
export const holdTheLineCutscenes = [
  briefingCutscene,
  flankCutscene,
  missionCompleteCutscene,
] as const;
