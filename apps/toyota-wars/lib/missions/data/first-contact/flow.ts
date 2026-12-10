// apps/toyota-wars/lib/missions/data/first-contact/flow.ts
import type { FlowScript } from "@/lib/cutscenes/cutscene.types";
import { createMissionSequence } from "@/lib/cutscenes/flow-registry";
import {
  autoNext,
  createStepRegistry,
  node,
  onEvent,
  onQte,
} from "@/lib/cutscenes/utils";
import { loadMissionData } from "../mission-data";
import type { GameMissionBundle } from "../../missions.registry";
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
import { acknowledgeContactQte } from "./qtes";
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
    radius: 140,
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
  acknowledgeContactQte,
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
      autoNext(FIRST_CONTACT_ENGAGEMENT_IDS.acknowledgeContactQte),
    ),
    [FIRST_CONTACT_ENGAGEMENT_IDS.acknowledgeContactQte]: node(
      "engagement",
      firstContactSteps.get(FIRST_CONTACT_ENGAGEMENT_IDS.acknowledgeContactQte),
      onQte({
        success: FIRST_CONTACT_ENGAGEMENT_IDS.commandWarning,
        failure: FIRST_CONTACT_ENGAGEMENT_IDS.commandWarning,
      }),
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

const registeredStepIds = new Set(firstContactSteps.all().map((step) => step.id));
const sequencedStepIds = new Set(
  firstContactFlow.getSteps().map((step) => step.id),
);

for (const step of firstContactSteps.all()) {
  if (!sequencedStepIds.has(step.id)) {
    throw new Error(
      `[first-contact] Step "${step.id}" is registered but missing from firstContactFlow`,
    );
  }
}

for (const cutscene of firstContactCutscenes) {
  if (!registeredStepIds.has(cutscene.id)) {
    throw new Error(
      `[first-contact] Cutscene "${cutscene.id}" is not in firstContactSteps`,
    );
  }
}

const debriefStepIds = new Set(
  firstContactFlow.getByBeat("debrief").map((entry) => entry.step.id),
);
const outroStepIds = new Set(
  firstContactFlow.getByBeat("outro").map((entry) => entry.step.id),
);
const endStepIds = new Set([...debriefStepIds, ...outroStepIds]);

export const flow: FlowScript = {
  id: FIRST_CONTACT_FLOW_IDS.flow,
  steps: firstContactFlow
    .getSteps()
    .filter((step) => !endStepIds.has(step.id)),
};

export const debrief: FlowScript = {
  id: `${FIRST_CONTACT_FLOW_IDS.flow}-debrief`,
  steps: firstContactFlow
    .getSteps()
    .filter((step) => debriefStepIds.has(step.id)),
};

export const outro: FlowScript = {
  id: `${FIRST_CONTACT_FLOW_IDS.flow}-outro`,
  steps: firstContactFlow
    .getSteps()
    .filter((step) => outroStepIds.has(step.id)),
};

export const firstContactBundle: GameMissionBundle = {
  mission: firstContact,
  flow,
  debrief,
  outro,
};
