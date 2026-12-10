// apps/toyota-wars/lib/missions/data/first-contact/cutscenes.ts
import { createCutscene } from "@/lib/cutscenes/createCutscene";
import {
  rel,
  onPlayer,
  atWorld,
  type CameraShotSpec,
} from "@/lib/mission-flow/camera/camera.types";
import dialogueData from "@/data/dialogue/01-first-contact.json";
import {
  FIRST_CONTACT_RECON_IDS,
  FIRST_CONTACT_ENGAGEMENT_IDS,
  FIRST_CONTACT_DEBRIEF_IDS,
  FIRST_CONTACT_OUTRO_IDS,
} from "./ids";
import { createDialogueResolver } from "@/lib/cutscenes/dialogue";
import {
  createStandbySquad,
  relativeActor,
} from "@/lib/cutscenes/actors";
import { ALLY_PALETTES } from "@/lib/palettes";
import type { FlowCutsceneActor } from "@/lib/cutscenes/cutscene.types";

const line = createDialogueResolver({
  missionKey: "first-contact",
  data: dialogueData,
  audioDir: "/audio/dialog/f01-first-contact",
});

const standbyActors = createStandbySquad();

/* ============================================================================
- Recon & Briefing
- Initial mission setup, drone deployment prompt, and target confirmation.
- ========================================================================== */

const briefingShot: CameraShotSpec = {
  from: { position: rel(-42, -32, 20), target: rel(-8, 10, 2), fov: 58 },
  to: { position: rel(-14, -16, 9), target: onPlayer(2.2), fov: 48 },
};

export const briefingCutscene = createCutscene({
  id: FIRST_CONTACT_RECON_IDS.briefing,
  title: "MISSION BRIEFING",
  durationMs: 4200,
  shot: briefingShot,
  actors: standbyActors,
  dialogue: [line("fc_brief_01", 6200), line("fc_drone_prompt", 4200)],
});

const confirmationShot: CameraShotSpec = {
  from: { position: rel(26, -34, 16), target: rel(0, -120, 4), fov: 56 },
  to: { position: rel(10, -14, 8), target: onPlayer(2.2), fov: 48 },
};

export const coordinatesConfirmedCutscene = createCutscene({
  id: FIRST_CONTACT_RECON_IDS.confirmation,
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
  from: { position: rel(34, -70, 24), target: rel(0, -170, 3), fov: 60 },
  to: { position: rel(18, -28, 11), target: rel(0, -120, 3), fov: 50 },
};

export const enemyApproachCutscene = createCutscene({
  id: FIRST_CONTACT_ENGAGEMENT_IDS.enemyApproach,
  title: "HOSTILE MOVEMENT",
  durationMs: 5200,
  shot: enemyApproachShot,
  actors: enemyApproachActors,
  dialogue: [line("fc_enemy_approach", 5200)],
});

const commandWarningShot: CameraShotSpec = {
  from: { position: rel(-20, -24, 10), target: onPlayer(2.2), fov: 52 },
  to: { position: rel(-10, -14, 7), target: onPlayer(2.2), fov: 46 },
};

export const commandWarningCutscene = createCutscene({
  id: FIRST_CONTACT_ENGAGEMENT_IDS.commandWarning,
  title: "ENGAGE",
  durationMs: 3200,
  shot: commandWarningShot,
  actors: standbyActors,
});

/* ============================================================================
- Mission Completion
- Post-combat debrief covering how the enemy detected the squad.
- ========================================================================== */

const missionCompleteShot: CameraShotSpec = {
  from: { position: rel(-16, -18, 10), target: onPlayer(2.2), fov: 50 },
  to: { position: rel(24, -42, 22), target: rel(0, -130, 3), fov: 58 },
};

export const missionCompleteCutscene = createCutscene({
  id: FIRST_CONTACT_DEBRIEF_IDS.complete,
  title: "SECTOR SECURED",
  caption: "Hostile patrol neutralized. Debriefing contact signature.",
  durationMs: 4200,
  shot: missionCompleteShot,
  actors: standbyActors,
  dialogue: [
    line("fc_post_battle_01", 4400),
    line("fc_post_battle_02", 6200),
    line("fc_post_battle_03", 5200),
  ],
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
  from: {
    position: atWorld([72, 24, 305]),
    target: atWorld([28, 3, 232]),
    fov: 55,
  },
  to: {
    position: atWorld([50, 14, 280]),
    target: atWorld([28, 2, 230]),
    fov: 50,
  },
};

export const extractionCutscene = createCutscene({
  id: FIRST_CONTACT_OUTRO_IDS.extraction,
  title: "CHECKPOINT",
  durationMs: 4200,
  shot: extractionShot,
  actors: extractionVehicles,
  dialogue: [line("fc_extraction_01", 4600), line("fc_extraction_02", 4200)],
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