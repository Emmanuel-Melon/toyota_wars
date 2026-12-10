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
  CUT_THE_HEAD_FLOW_IDS,
  CUT_THE_HEAD_RECON_IDS,
  CUT_THE_HEAD_ENGAGEMENT_IDS,
  CUT_THE_HEAD_DEBRIEF_IDS,
  CUT_THE_HEAD_OUTRO_IDS,
} from "./ids";
import {
  briefingCutscene,
  targetConfirmedCutscene,
  warbandAdvanceCutscene,
  commandWarningCutscene,
  missionCompleteCutscene,
  extractionCutscene,
  cutTheHeadCutscenes,
} from "./cutscenes";
import type { FlowTaskStep } from "@/lib/mission-flow/mission-flow.types";

export const cutTheHead = loadMissionData("cut-the-head");

const warbandPoints = cutTheHead.squads.find((squad) => squad.id === "warband")
  ?.spawnPoints ?? [{ x: 0, z: -225 }];

const reconTarget = {
  x: warbandPoints.reduce((sum, point) => sum + point.x, 0) / warbandPoints.length,
  z: warbandPoints.reduce((sum, point) => sum + point.z, 0) / warbandPoints.length,
};

const reconTask: FlowTaskStep = {
  type: "task",
  id: CUT_THE_HEAD_RECON_IDS.reconTask,
  title: "RECONNAISSANCE",
  caption: "Find the command vehicle.",
  objective: "Use drone recon and mark the command vehicle",
  hint: "Press V to activate drone. Look for the heavy vehicle with the tall mast, then press M over it to mark and report coordinates.",
  task: {
    kind: "drone-recon-confirm",
    target: reconTarget,
    radius: 120,
  },
};

const exitDroneTask: FlowTaskStep = {
  type: "task",
  id: CUT_THE_HEAD_RECON_IDS.exitDroneTask,
  title: "RECONNAISSANCE",
  caption: "Target marked. Return to vehicle control before the drone burns out.",
  objective: "Exit drone mode",
  hint: "Press V to exit drone mode and return to your vehicle.",
  task: {
    kind: "exit-drone",
  },
};

export const cutTheHeadSteps = createStepRegistry([
  briefingCutscene,
  reconTask,
  exitDroneTask,
  targetConfirmedCutscene,
  warbandAdvanceCutscene,
  commandWarningCutscene,
  missionCompleteCutscene,
  extractionCutscene,
]);

export const cutTheHeadFlow = createMissionSequence({
  sequenceId: CUT_THE_HEAD_FLOW_IDS.flow,
  initialStepId: CUT_THE_HEAD_RECON_IDS.briefing,
  nodes: {
    [CUT_THE_HEAD_RECON_IDS.briefing]: node(
      "briefing",
      cutTheHeadSteps.get(CUT_THE_HEAD_RECON_IDS.briefing),
      autoNext(CUT_THE_HEAD_RECON_IDS.reconTask),
    ),
    [CUT_THE_HEAD_RECON_IDS.reconTask]: node(
      "recon",
      cutTheHeadSteps.get(CUT_THE_HEAD_RECON_IDS.reconTask),
      onEvent("TARGETS_MARKED", CUT_THE_HEAD_RECON_IDS.exitDroneTask),
    ),
    [CUT_THE_HEAD_RECON_IDS.exitDroneTask]: node(
      "recon",
      cutTheHeadSteps.get(CUT_THE_HEAD_RECON_IDS.exitDroneTask),
      onEvent("DRONE_EXITED", CUT_THE_HEAD_RECON_IDS.confirmation),
    ),
    [CUT_THE_HEAD_RECON_IDS.confirmation]: node(
      "recon",
      cutTheHeadSteps.get(CUT_THE_HEAD_RECON_IDS.confirmation),
      autoNext(CUT_THE_HEAD_ENGAGEMENT_IDS.warbandAdvance),
    ),
    [CUT_THE_HEAD_ENGAGEMENT_IDS.warbandAdvance]: node(
      "engagement",
      cutTheHeadSteps.get(CUT_THE_HEAD_ENGAGEMENT_IDS.warbandAdvance),
      autoNext(CUT_THE_HEAD_ENGAGEMENT_IDS.commandWarning),
    ),
    [CUT_THE_HEAD_ENGAGEMENT_IDS.commandWarning]: node(
      "engagement",
      cutTheHeadSteps.get(CUT_THE_HEAD_ENGAGEMENT_IDS.commandWarning),
      onEvent("LEADER_DESTROYED", CUT_THE_HEAD_DEBRIEF_IDS.complete),
    ),
    [CUT_THE_HEAD_DEBRIEF_IDS.complete]: node(
      "debrief",
      cutTheHeadSteps.get(CUT_THE_HEAD_DEBRIEF_IDS.complete),
      autoNext(),
    ),
    [CUT_THE_HEAD_OUTRO_IDS.extraction]: node(
      "outro",
      cutTheHeadSteps.get(CUT_THE_HEAD_OUTRO_IDS.extraction),
      autoNext(),
    ),
  },
});

const {
  flow,
  debrief,
  outro,
  bundle: cutTheHeadBundle,
} = createMissionFlowBundle({
  missionKey: "cut-the-head",
  sequenceId: CUT_THE_HEAD_FLOW_IDS.flow,
  mission: cutTheHead,
  steps: cutTheHeadSteps,
  sequence: cutTheHeadFlow,
  cutscenes: cutTheHeadCutscenes,
});

export { flow, debrief, outro, cutTheHeadBundle };