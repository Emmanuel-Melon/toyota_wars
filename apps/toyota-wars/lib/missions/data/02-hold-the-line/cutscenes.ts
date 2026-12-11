// hold-the-line/cutscenes.ts
import { createCutscene } from "@/lib/cutscenes/createCutscene";
import {
  rel,
  onPlayer,
  type CameraShotSpec,
} from "@/lib/mission-flow/camera/camera.types";
import dialogueData from "@/data/missions/02-hold-the-line/dialogue.json";
import { createDialogueResolver } from "@/lib/cutscenes/dialog.resolver";
import { createStandbySquad } from "@/lib/cutscenes/actors";
import {
  FLANK_CUTSCENE_ID,
  HOLD_THE_LINE_BRIEFING_IDS,
  HOLD_THE_LINE_DEBRIEF_IDS,
} from "./ids";

const dialogue = createDialogueResolver({
  data: dialogueData,
});

const standbyActors = createStandbySquad();

const chaseCamFrom = {
  position: rel(0, -9, 5.5),
  target: rel(0, 6, 1.2),
  fov: 58,
} as const;

/* ============================================================================
- Mission Briefing
- The southern scout line has gone silent; the band is saturated.
- ========================================================================== */

const briefingShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(-14, -16, 9), target: onPlayer(2.2), fov: 48 },
};

export const briefingCutscene = createCutscene({
  id: HOLD_THE_LINE_BRIEFING_IDS.briefing,
  title: "MISSION BRIEFING",
  shot: briefingShot,
  actors: standbyActors,
  dialogue: dialogue.beat("briefing"),
});

/* ============================================================================
- Flanking Fire
- Type 63 support opens fire from the left flank as the waves arrive.
- Opens on the gameplay chase camera, then sweeps out to the flank view.
- ========================================================================== */

const wideShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(-24, -26, 12), target: onPlayer(2.4), fov: 52 },
};

export const flankCutscene = createCutscene({
  id: FLANK_CUTSCENE_ID,
  title: "FLANKING FIRE",
  caption: "Type 63 support is opening fire from the left flank.",
  shot: wideShot,
  dialogue: dialogue.beat("engagement"),
});

/* ============================================================================
- Mission Completion
- Post-combat debrief: the last hull carried no markings anyone recognizes.
- ========================================================================== */

const missionCompleteShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(24, -30, 16), target: rel(40, -100, 3), fov: 54 },
};

export const missionCompleteCutscene = createCutscene({
  id: HOLD_THE_LINE_DEBRIEF_IDS.complete,
  title: "LINE HELD",
  caption: "Waves repelled. Debriefing the last contact.",
  shot: missionCompleteShot,
  actors: standbyActors,
  dialogue: dialogue.beat("debrief"),
});

/** Canonical cutscene registration list. Add new cutscenes here so the flow
 * registry can assert they are sequenced. */
export const holdTheLineCutscenes = [
  briefingCutscene,
  flankCutscene,
  missionCompleteCutscene,
] as const;
