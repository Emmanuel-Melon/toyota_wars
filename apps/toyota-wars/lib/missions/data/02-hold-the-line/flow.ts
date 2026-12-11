import { createMissionSequence } from "@/lib/cutscenes/flow-registry";
import { autoNext, createStepRegistry, node } from "@/lib/cutscenes/utils";
import { loadMissionData } from "../mission-data";
import {
  FLANK_CUTSCENE_ID,
  HOLD_THE_LINE_BRIEFING_IDS,
  HOLD_THE_LINE_DEBRIEF_IDS,
  HOLD_THE_LINE_FLOW_ID,
} from "./ids";
import {
  briefingCutscene,
  flankCutscene,
  holdTheLineCutscenes,
  missionCompleteCutscene,
} from "./cutscenes";
import { createMissionFlowBundle } from "@/lib/cutscenes/mission-flow-bundle";

export const holdTheLine = loadMissionData("hold-the-line");

export const holdTheLineSteps = createStepRegistry([
  briefingCutscene,
  flankCutscene,
  missionCompleteCutscene,
]);

export const holdTheLineFlow = createMissionSequence({
  sequenceId: HOLD_THE_LINE_FLOW_ID,
  initialStepId: HOLD_THE_LINE_BRIEFING_IDS.briefing,
  nodes: {
    [HOLD_THE_LINE_BRIEFING_IDS.briefing]: node(
      "briefing",
      holdTheLineSteps.get(HOLD_THE_LINE_BRIEFING_IDS.briefing),
      autoNext(FLANK_CUTSCENE_ID),
    ),
    [FLANK_CUTSCENE_ID]: node(
      "engagement",
      holdTheLineSteps.get(FLANK_CUTSCENE_ID),
      autoNext(),
    ),
    [HOLD_THE_LINE_DEBRIEF_IDS.complete]: node(
      "debrief",
      holdTheLineSteps.get(HOLD_THE_LINE_DEBRIEF_IDS.complete),
      autoNext(),
    ),
  },
});

const {
  flow,
  debrief,
  outro,
  bundle: holdTheLineBundle,
} = createMissionFlowBundle({
  missionKey: "hold-the-line",
  sequenceId: HOLD_THE_LINE_FLOW_ID,
  mission: holdTheLine,
  steps: holdTheLineSteps,
  sequence: holdTheLineFlow,
  cutscenes: holdTheLineCutscenes,
});

export { flow, debrief, outro, holdTheLineBundle };
