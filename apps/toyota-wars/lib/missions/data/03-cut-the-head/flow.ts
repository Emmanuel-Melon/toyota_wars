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

export const cutTheHead = loadMissionData("cut-the-head");

export const cutTheHeadSteps = createStepRegistry([
  briefingCutscene,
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
      autoNext(CUT_THE_HEAD_RECON_IDS.confirmation),
    ),
    [CUT_THE_HEAD_RECON_IDS.confirmation]: node(
      "briefing",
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
