// apps/toyota-wars/lib/missions/data/01-first-contact/cutscenes.ts
import { createCutscene } from "@/lib/cutscenes/createCutscene";
import {
  rel,
  onPlayer,
  atWorld,
  type CameraShotSpec,
} from "@/lib/mission-flow/camera/camera.types";
import dialogueData from "@/data/missions/01-first-contact/dialogue.json";
import {
  FIRST_CONTACT_RECON_IDS,
  FIRST_CONTACT_ENGAGEMENT_IDS,
  FIRST_CONTACT_DEBRIEF_IDS,
  FIRST_CONTACT_OUTRO_IDS,
} from "./ids";
import { createDialogueResolver } from "@/lib/cutscenes/dialog.resolver";
import {
  createStandbySquad,
  relativeActor,
} from "@/lib/cutscenes/actors";
import { ALLY_PALETTES } from "@/lib/palettes";
import type { FlowCutsceneActor } from "@/lib/cutscenes/cutscene.types";

const dialogue = createDialogueResolver({
  data: dialogueData,
});

const standbyActors = createStandbySquad();

/* ============================================================================
- Recon & Briefing
- Initial mission setup, drone deployment prompt, and target confirmation.
- ========================================================================== */

const chaseCamFrom = {
  position: rel(0, -9, 5.5),
  target: rel(0, 6, 1.2),
  fov: 58,
} as const;

const briefingShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(-14, -16, 9), target: onPlayer(2.2), fov: 48 },
};

export const briefingCutscene = createCutscene({
  id: FIRST_CONTACT_RECON_IDS.briefing,
  title: "MISSION BRIEFING",
  shot: briefingShot,
  actors: standbyActors,
  dialogue: dialogue.beat("briefing"),
});

const confirmationShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(10, -14, 8), target: onPlayer(2.2), fov: 48 },
};

export const coordinatesConfirmedCutscene = createCutscene({
  id: FIRST_CONTACT_RECON_IDS.confirmation,
  title: "COORDINATES RECEIVED",
  shot: confirmationShot,
  actors: standbyActors,
  dialogue: dialogue.beat("confirmation"),
});

/* ============================================================================
- Hostile Contact & Engagement
- Enemy approach from the eastern ridge and final call to engage.
- ========================================================================== */

const enemyApproachActors = [
  relativeActor(
    "enemy-approach-1",
    "enemy",
    { side: -24, forward: -210 },
    { side: -18, forward: -120 },
  ),
  relativeActor(
    "enemy-approach-2",
    "enemy",
    { side: 0, forward: -240 },
    { side: 0, forward: -140 },
  ),
  relativeActor(
    "enemy-approach-3",
    "enemy",
    { side: 24, forward: -210 },
    { side: 18, forward: -120 },
  ),
];

const enemyApproachShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(18, -28, 11), target: rel(0, -120, 3), fov: 50 },
};

export const enemyApproachCutscene = createCutscene({
  id: FIRST_CONTACT_ENGAGEMENT_IDS.enemyApproach,
  title: "HOSTILE MOVEMENT",
  shot: enemyApproachShot,
  actors: enemyApproachActors,
  dialogue: [dialogue.line("engagement", "fc_enemy_approach")],
});

const commandWarningShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(-10, -14, 7), target: onPlayer(2.2), fov: 46 },
};

export const commandWarningCutscene = createCutscene({
  id: FIRST_CONTACT_ENGAGEMENT_IDS.commandWarning,
  title: "ENGAGE",
  shot: commandWarningShot,
  actors: standbyActors,
  dialogue: [dialogue.line("engagement", "fc_move_ack")],
});

/* ============================================================================
- Mission Completion
- Post-combat debrief covering how the enemy detected the squad.
- ========================================================================== */

const missionCompleteShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: { position: rel(24, -42, 22), target: rel(0, -130, 3), fov: 58 },
};

export const missionCompleteCutscene = createCutscene({
  id: FIRST_CONTACT_DEBRIEF_IDS.complete,
  title: "SECTOR SECURED",
  caption: "Hostile patrol neutralized. Debriefing contact signature.",
  shot: missionCompleteShot,
  actors: standbyActors,
  dialogue: dialogue.beat("debrief"),
});

/* ============================================================================
- Extraction & Handoff
- Player returns to the checkpoint; two friendly tanks wait at the base while
- comms are reported compromised. Plays on mission success, then the campaign
- advances to the next mission.
- ========================================================================== */

// Parked south of the checkpoint structure (28,235), facing the approaching
// player (-z). World anchors keep the shot framed on the base regardless of
// where inside the return zone the player stopped.
const extractionVehicles: FlowCutsceneActor[] = [
  {
    id: "extraction-vehicle-west",
    from: { at: "world", position: [12, 0, 222] },
    to: { at: "world", position: [12, 0, 222] },
    palette: "ally",
    heading: Math.PI,
    vehicle: { model: "land-cruiser", palette: ALLY_PALETTES.tan },
  },
  {
    id: "extraction-vehicle-east",
    from: { at: "world", position: [44, 0, 222] },
    to: { at: "world", position: [44, 0, 222] },
    palette: "ally",
    heading: Math.PI,
    vehicle: { model: "land-cruiser", palette: ALLY_PALETTES.terracotta },
  },
];

const extractionShot: CameraShotSpec = {
  from: chaseCamFrom,
  to: {
    position: atWorld([50, 14, 280]),
    target: atWorld([28, 2, 230]),
    fov: 50,
  },
};

export const extractionCutscene = createCutscene({
  id: FIRST_CONTACT_OUTRO_IDS.extraction,
  title: "CHECKPOINT",
  shot: extractionShot,
  actors: extractionVehicles,
  dialogue: dialogue.beat("extraction"),
});

/** Canonical cutscene registration list. Add new cutscenes here so the flow
 * registry can assert they are sequenced. */
export const firstContactCutscenes = [
  briefingCutscene,
  coordinatesConfirmedCutscene,
  enemyApproachCutscene,
  commandWarningCutscene,
  missionCompleteCutscene,
  extractionCutscene,
] as const;