// apps/toyota-wars/lib/missions/data/01-first-contact/cutscenes.ts
import { createCutscene } from "@/lib/cutscenes/createCutscene";
import dialogueData from "@/data/missions/01-first-contact/dialogue.json";
import {
  FIRST_CONTACT_RECON_IDS,
  FIRST_CONTACT_ENGAGEMENT_IDS,
  FIRST_CONTACT_DEBRIEF_IDS,
  FIRST_CONTACT_OUTRO_IDS,
} from "./ids";
import { createDialogueResolver } from "@/lib/cutscenes/dialog.resolver";
import { firstContactShots } from "./camera";

const dialogue = createDialogueResolver({
  data: dialogueData,
});

/* ============================================================================
- Recon & Briefing
- Initial mission setup, drone deployment prompt, and target confirmation.
- All vehicles and squads come directly from the mission's arena & squads data.
- ========================================================================== */

export const briefingCutscene = createCutscene({
  id: FIRST_CONTACT_RECON_IDS.briefing,
  title: "MISSION BRIEFING",
  shot: firstContactShots.briefing,
  dialogue: dialogue.beat("briefing"),
});

export const coordinatesConfirmedCutscene = createCutscene({
  id: FIRST_CONTACT_RECON_IDS.confirmation,
  title: "COORDINATES RECEIVED",
  shot: firstContactShots.confirmation,
  dialogue: dialogue.beat("confirmation"),
});

/* ============================================================================
- Hostile Contact & Engagement
- Enemy scouts advance from the northern road and final call to engage.
- ========================================================================== */

export const enemyApproachCutscene = createCutscene({
  id: FIRST_CONTACT_ENGAGEMENT_IDS.enemyApproach,
  title: "HOSTILE MOVEMENT",
  shot: firstContactShots.enemyApproach,
  dialogue: [dialogue.line("engagement", "fc_enemy_approach")],
});

export const commandWarningCutscene = createCutscene({
  id: FIRST_CONTACT_ENGAGEMENT_IDS.commandWarning,
  title: "ENGAGE",
  shot: firstContactShots.commandWarning,
  dialogue: [dialogue.line("engagement", "fc_move_ack")],
});

/* ============================================================================
- Mission Completion
- Post-combat debrief covering how the enemy detected the squad.
- ========================================================================== */

export const missionCompleteCutscene = createCutscene({
  id: FIRST_CONTACT_DEBRIEF_IDS.complete,
  title: "SECTOR SECURED",
  caption: "Hostile patrol neutralized. Debriefing contact signature.",
  shot: firstContactShots.missionComplete,
  dialogue: dialogue.beat("debrief"),
});

/* ============================================================================
- Extraction & Handoff
- Player returns to the allied FOB; the live base garrison and player squad
- are framed in the courtyard while comms are reported compromised.
- ========================================================================== */

export const extractionCutscene = createCutscene({
  id: FIRST_CONTACT_OUTRO_IDS.extraction,
  title: "ALLIED BASE",
  shot: firstContactShots.extraction,
  dialogue: dialogue.beat("extraction"),
});

/** Canonical cutscene registration list. Add new cutscenes here so the flow
- registry can assert they are sequenced. */
export const firstContactCutscenes = [
  briefingCutscene,
  coordinatesConfirmedCutscene,
  enemyApproachCutscene,
  commandWarningCutscene,
  missionCompleteCutscene,
  extractionCutscene,
] as const;
