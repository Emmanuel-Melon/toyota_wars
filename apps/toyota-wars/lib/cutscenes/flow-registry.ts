// apps/toyota-wars/lib/cutscenes/flow-registry.ts
import type {
  FlowNode,
  MissionBeat,
  MissionSequenceDefinition,
} from "./cutscene.types";

export function createMissionSequence(def: MissionSequenceDefinition) {
  const { sequenceId, initialStepId, nodes } = def;

  if (!nodes[initialStepId]) {
    throw new Error(`[${sequenceId}] Missing initial step "${initialStepId}"`);
  }

  const assertTarget = (fromId: string, targetId?: string) => {
    if (targetId && !nodes[targetId]) {
      throw new Error(
        `[${sequenceId}] Step "${fromId}" points to unknown step "${targetId}"`,
      );
    }
  };

  for (const [stepId, node] of Object.entries(nodes)) {
    if (node.step.id !== stepId) {
      throw new Error(
        `[${sequenceId}] Node key "${stepId}" does not match step.id "${node.step.id}"`,
      );
    }

    if (node.transition.type === "auto" || node.transition.type === "event") {
      assertTarget(stepId, node.transition.nextStepId);
    } else {
      assertTarget(stepId, node.transition.fallbackStepId);
      for (const targetId of Object.values(node.transition.branches)) {
        assertTarget(stepId, targetId);
      }
    }
  }

  return {
    sequenceId,
    initialStepId,
    getNode: (stepId: string): FlowNode | undefined => nodes[stepId],
    getByBeat: (beat: MissionBeat): FlowNode[] =>
      Object.values(nodes).filter((node) => node.beat === beat),
    getSteps: () => Object.values(nodes).map((node) => node.step),
    getCutscenes: () =>
      Object.values(nodes)
        .filter((node) => node.step.type === "cutscene")
        .map((node) => node.step),
  };
}

export type MissionSequenceRegistry = ReturnType<typeof createMissionSequence>;
