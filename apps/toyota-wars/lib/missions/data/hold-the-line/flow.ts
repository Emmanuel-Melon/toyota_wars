
             // apps/toyota-wars/lib/missions/data/hold-the-line/flow.ts
import type { FlowScript } from "@/lib/cutscenes/cutscene.types";
import { createMissionSequence } from "@/lib/cutscenes/flow-registry";
import { autoNext, createStepRegistry, node } from "@/lib/cutscenes/utils";
import { loadMissionData } from "../mission-data";
import type { GameMissionBundle } from "../../missions.registry";
import { FLANK_CUTSCENE_ID, HOLD_THE_LINE_FLOW_ID } from "./ids";
import { flankCutscene, holdTheLineCutscenes } from "./cutscenes";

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

const registeredStepIds = new Set(
  holdTheLineSteps.all().map((step) => step.id),
);
const sequencedStepIds = new Set(
  holdTheLineFlow.getSteps().map((step) => step.id),
);

for (const step of holdTheLineSteps.all()) {
  if (!sequencedStepIds.has(step.id)) {
    throw new Error(
      `[hold-the-line] Step "${step.id}" is registered but missing from holdTheLineFlow`,
    );
  }
}

for (const cutscene of holdTheLineCutscenes) {
  if (!registeredStepIds.has(cutscene.id)) {
    throw new Error(
      `[hold-the-line] Cutscene "${cutscene.id}" is not in holdTheLineSteps`,
    );
  }
}

const debriefStepIds = new Set(
  holdTheLineFlow.getByBeat("debrief").map((entry) => entry.step.id),
);
const outroStepIds = new Set(
  holdTheLineFlow.getByBeat("outro").map((entry) => entry.step.id),
);
const endStepIds = new Set([...debriefStepIds, ...outroStepIds]);

export const flow: FlowScript = {
  id: HOLD_THE_LINE_FLOW_ID,
  steps: holdTheLineFlow
    .getSteps()
    .filter((step) => !endStepIds.has(step.id)),
};

export const debrief: FlowScript = {
  id: `${HOLD_THE_LINE_FLOW_ID}-debrief`,
  steps: holdTheLineFlow
    .getSteps()
    .filter((step) => debriefStepIds.has(step.id)),
};

export const outro: FlowScript = {
  id: `${HOLD_THE_LINE_FLOW_ID}-outro`,
  steps: holdTheLineFlow
    .getSteps()
    .filter((step) => outroStepIds.has(step.id)),
};

export const holdTheLineBundle: GameMissionBundle = {
  mission: holdTheLine,
  flow,
  ...(debrief.steps.length > 0 ? { debrief } : {}),
  ...(outro.steps.length > 0 ? { outro } : {}),
};
