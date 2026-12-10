import { createMissionSequence } from "@/lib/cutscenes/flow-registry";
import { autoNext, createStepRegistry, node } from "@/lib/cutscenes/utils";
import { loadMissionData } from "../mission-data";
import { FLANK_CUTSCENE_ID, HOLD_THE_LINE_FLOW_ID } from "./ids";
import { flankCutscene, holdTheLineCutscenes } from "./cutscenes";
import { createMissionFlowBundle } from "@/lib/cutscenes/mission-flow-bundle";

export const holdTheLine = loadMissionData("hold-the-line");

export const holdTheLineSteps = createStepRegistry([flankCutscene]);

export const holdTheLineFlow = createMissionSequence({
  sequenceId: HOLD_THE_LINE_FLOW_ID,
  initialStepId: FLANK_CUTSCENE_ID,
  nodes: {
    [FLANK_CUTSCENE_ID]: node(
      "briefing",
      holdTheLineSteps.get(FLANK_CUTSCENE_ID),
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