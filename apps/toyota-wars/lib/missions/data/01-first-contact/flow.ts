// apps/toyota-wars/lib/missions/data/01-first-contact/flow.ts
import { createMissionSequence } from "@/lib/cutscenes/flow-registry";
import {
  autoNext,
  createStepRegistry,
  node,
  onEvent,
} from "@/lib/cutscenes/utils";
import { loadMissionData } from "../mission-data";
import { createMissionFlowBundle } from "@/lib/cutscenes/mission-flow-bundle";
import {
  FIRST_CONTACT_FLOW_IDS,
  FIRST_CONTACT_RECON_IDS,
  FIRST_CONTACT_ENGAGEMENT_IDS,
  FIRST_CONTACT_DEBRIEF_IDS,
  FIRST_CONTACT_OUTRO_IDS,
} from "./ids";
import {
  briefingCutscene,
  commandWarningCutscene,
  coordinatesConfirmedCutscene,
  enemyApproachCutscene,
  extractionCutscene,
  firstContactCutscenes,
  missionCompleteCutscene,
} from "./cutscenes";
import type { FlowTaskStep } from "@/lib/mission-flow/mission-flow.types";

export const firstContact = loadMissionData("first-contact");

const scoutPoints = firstContact.squads.find((squad) => squad.id === "scouts")
  ?.spawnPoints ?? [{ x: 0, z: -200 }];

const reconTarget = {
  x: scoutPoints.reduce((sum, point) => sum + point.x, 0) / scoutPoints.length,
  z: scoutPoints.reduce((sum, point) => sum + point.z, 0) / scoutPoints.length,
};

const reconTask: FlowTaskStep = {
  type: "task",
  id: FIRST_CONTACT_RECON_IDS.reconTask,
  title: "RECONNAISSANCE",
  caption: "Locate the enemy patrol.",
  objective: "Use drone recon and mark enemy coordinates",
  hint: "Press V to activate drone. Rotate with R, then press M over the contact area to mark and report coordinates.",
  task: {
    kind: "drone-recon-confirm",
    target: reconTarget,
    targetSquadId: "scouts",
    radius: 90,
    locksContact: true,
  },
};

const exitDroneTask: FlowTaskStep = {
  type: "task",
  id: FIRST_CONTACT_RECON_IDS.exitDroneTask,
  title: "RECONNAISSANCE",
  caption: "Coordinates marked. Return to vehicle control.",
  objective: "Exit drone mode",
  hint: "Press V to exit drone mode and return to your vehicle.",
  task: {
    kind: "exit-drone",
  },
};

export const firstContactSteps = createStepRegistry([
  briefingCutscene,
  reconTask,
  exitDroneTask,
  coordinatesConfirmedCutscene,
  enemyApproachCutscene,
  commandWarningCutscene,
  missionCompleteCutscene,
  extractionCutscene,
]);

export const firstContactFlow = createMissionSequence({
  sequenceId: FIRST_CONTACT_FLOW_IDS.flow,
  initialStepId: FIRST_CONTACT_RECON_IDS.briefing,
  nodes: {
    [FIRST_CONTACT_RECON_IDS.briefing]: node(
      "briefing",
      firstContactSteps.get(FIRST_CONTACT_RECON_IDS.briefing),
      autoNext(FIRST_CONTACT_RECON_IDS.reconTask),
    ),
    [FIRST_CONTACT_RECON_IDS.reconTask]: node(
      "recon",
      firstContactSteps.get(FIRST_CONTACT_RECON_IDS.reconTask),
      onEvent("TARGETS_MARKED", FIRST_CONTACT_RECON_IDS.exitDroneTask),
    ),
    [FIRST_CONTACT_RECON_IDS.exitDroneTask]: node(
      "recon",
      firstContactSteps.get(FIRST_CONTACT_RECON_IDS.exitDroneTask),
      onEvent("DRONE_EXITED", FIRST_CONTACT_RECON_IDS.confirmation),
    ),
    [FIRST_CONTACT_RECON_IDS.confirmation]: node(
      "recon",
      firstContactSteps.get(FIRST_CONTACT_RECON_IDS.confirmation),
      autoNext(FIRST_CONTACT_ENGAGEMENT_IDS.enemyApproach),
    ),
    [FIRST_CONTACT_ENGAGEMENT_IDS.enemyApproach]: node(
      "engagement",
      firstContactSteps.get(FIRST_CONTACT_ENGAGEMENT_IDS.enemyApproach),
      autoNext(FIRST_CONTACT_ENGAGEMENT_IDS.commandWarning),
    ),
    [FIRST_CONTACT_ENGAGEMENT_IDS.commandWarning]: node(
      "engagement",
      firstContactSteps.get(FIRST_CONTACT_ENGAGEMENT_IDS.commandWarning),
      onEvent("HOSTILES_DESTROYED", FIRST_CONTACT_DEBRIEF_IDS.complete),
    ),
    [FIRST_CONTACT_DEBRIEF_IDS.complete]: node(
      "debrief",
      firstContactSteps.get(FIRST_CONTACT_DEBRIEF_IDS.complete),
      autoNext(),
    ),
    [FIRST_CONTACT_OUTRO_IDS.extraction]: node(
      "outro",
      firstContactSteps.get(FIRST_CONTACT_OUTRO_IDS.extraction),
      autoNext(),
    ),
  },
});

const {
  flow,
  debrief,
  outro,
  bundle: firstContactBundle,
} = createMissionFlowBundle({
  missionKey: "first-contact",
  sequenceId: FIRST_CONTACT_FLOW_IDS.flow,
  mission: firstContact,
  steps: firstContactSteps,
  sequence: firstContactFlow,
  cutscenes: firstContactCutscenes,
});

export { flow, debrief, outro, firstContactBundle };
