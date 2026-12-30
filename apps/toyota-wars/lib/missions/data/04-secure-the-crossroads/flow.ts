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
  CROSSROADS_FLOW_IDS,
  CROSSROADS_BRIEFING_IDS,
  CROSSROADS_ENGAGEMENT_IDS,
  CROSSROADS_DEBRIEF_IDS,
  CROSSROADS_OUTRO_IDS,
  CROSSROADS_OBJECTIVE_IDS,
} from "./ids";
import {
  briefingCutscene,
  junctionTakenCutscene,
  missionCompleteCutscene,
  extractionCutscene,
  secureTheCrossroadsCutscenes,
} from "./cutscenes";
import type { FlowTaskStep } from "@/lib/mission-flow/mission-flow.types";

export const secureTheCrossroads = loadMissionData("secure-the-crossroads");

const crossroadsTarget = secureTheCrossroads.zones?.find(
  (zone) => zone.id === "crossroads",
)?.position ?? { x: 0, z: -120 };

const advanceTask: FlowTaskStep = {
  type: "task",
  id: CROSSROADS_ENGAGEMENT_IDS.advanceTask,
  title: "ADVANCE",
  caption: "Move the Guard section up the road.",
  objective: "Order the Guard section to take the crossroads",
  hint: "Open Battlefield Command and order the Guard section to advance to the crossroads. Stay behind them and cover their flank.",
  task: {
    kind: "capture-zone",
    target: crossroadsTarget,
    radius: 54,
  },
};

const holdTask: FlowTaskStep = {
  type: "task",
  id: CROSSROADS_ENGAGEMENT_IDS.holdTask,
  title: "HOLD THE JUNCTION",
  caption: "Hold the crossroads against the counterattack.",
  objective: "Hold the crossroads for 90 seconds",
  hint: "Keep the Guard section alive and the counterattack off the junction until the timer runs out.",
  task: {
    kind: "hold-zone",
    target: crossroadsTarget,
    radius: 75,
    seconds: 90,
  },
};

export const secureTheCrossroadsSteps = createStepRegistry([
  briefingCutscene,
  advanceTask,
  junctionTakenCutscene,
  holdTask,
  missionCompleteCutscene,
  extractionCutscene,
]);

export const secureTheCrossroadsFlow = createMissionSequence({
  sequenceId: CROSSROADS_FLOW_IDS.flow,
  initialStepId: CROSSROADS_BRIEFING_IDS.briefing,
  nodes: {
    [CROSSROADS_BRIEFING_IDS.briefing]: node(
      "briefing",
      secureTheCrossroadsSteps.get(CROSSROADS_BRIEFING_IDS.briefing),
      autoNext(CROSSROADS_ENGAGEMENT_IDS.advanceTask),
    ),
    [CROSSROADS_ENGAGEMENT_IDS.advanceTask]: node(
      "engagement",
      secureTheCrossroadsSteps.get(CROSSROADS_ENGAGEMENT_IDS.advanceTask),
      onEvent("CROSSROADS_CAPTURED", CROSSROADS_ENGAGEMENT_IDS.junctionTaken),
    ),
    [CROSSROADS_ENGAGEMENT_IDS.junctionTaken]: node(
      "engagement",
      secureTheCrossroadsSteps.get(CROSSROADS_ENGAGEMENT_IDS.junctionTaken),
      autoNext(CROSSROADS_ENGAGEMENT_IDS.holdTask),
    ),
    [CROSSROADS_ENGAGEMENT_IDS.holdTask]: node(
      "engagement",
      secureTheCrossroadsSteps.get(CROSSROADS_ENGAGEMENT_IDS.holdTask),
      onEvent("CROSSROADS_HELD", CROSSROADS_DEBRIEF_IDS.complete),
    ),
    [CROSSROADS_DEBRIEF_IDS.complete]: node(
      "debrief",
      secureTheCrossroadsSteps.get(CROSSROADS_DEBRIEF_IDS.complete),
      autoNext(),
    ),
    [CROSSROADS_OUTRO_IDS.extraction]: node(
      "outro",
      secureTheCrossroadsSteps.get(CROSSROADS_OUTRO_IDS.extraction),
      autoNext(),
    ),
  },
});

const {
  flow,
  debrief,
  outro,
  bundle: secureTheCrossroadsBundle,
} = createMissionFlowBundle({
  missionKey: "secure-the-crossroads",
  sequenceId: CROSSROADS_FLOW_IDS.flow,
  mission: secureTheCrossroads,
  steps: secureTheCrossroadsSteps,
  sequence: secureTheCrossroadsFlow,
  cutscenes: secureTheCrossroadsCutscenes,
});

export { flow, debrief, outro, secureTheCrossroadsBundle };
