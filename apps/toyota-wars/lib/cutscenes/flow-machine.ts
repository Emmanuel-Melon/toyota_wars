// apps/toyota-wars/lib/cutscenes/flow-machine.ts
import type { FlowPhase, QteOutcome } from "../mission-flow/mission-flow.types";
import type { MissionSequenceRegistry } from "./flow-registry";
import type { FlowNode } from "./cutscene.types";

export type FlowMachineSnapshot = {
  sequenceId: string;
  phase: FlowPhase;
  currentNode: FlowNode | null;
  qteOutcomes: Readonly<Record<string, QteOutcome>>;
  isComplete: boolean;
};

const stepTypeToPhase = (node: FlowNode | null): FlowPhase => {
  if (!node) return "gameplay";
  if (node.step.type === "cutscene") return "cutscene";
  if (node.step.type === "qte") return "qte";
  return "gameplay";
};

export function createFlowMachine(registry: MissionSequenceRegistry) {
  let currentNode: FlowNode | null =
    registry.getNode(registry.initialStepId) ?? null;
  const qteOutcomes: Record<string, QteOutcome> = {};

  const getSnapshot = (): FlowMachineSnapshot => ({
    sequenceId: registry.sequenceId,
    phase: stepTypeToPhase(currentNode),
    currentNode,
    qteOutcomes: { ...qteOutcomes },
    isComplete: currentNode === null,
  });

  const goTo = (nextStepId?: string): FlowMachineSnapshot => {
    currentNode = nextStepId ? (registry.getNode(nextStepId) ?? null) : null;
    return getSnapshot();
  };

  return {
    getSnapshot,

    /** Advance when a cutscene timer/dialogue finishes or is skipped */
    completeStep(): FlowMachineSnapshot {
      if (!currentNode || currentNode.transition.type !== "auto") {
        return getSnapshot();
      }
      return goTo(currentNode.transition.nextStepId);
    },

    /** Advance when a task or combat milestone fires (e.g. task.kind or wave cleared) */
    dispatchEvent(event: string): FlowMachineSnapshot {
      if (
        !currentNode ||
        currentNode.transition.type !== "event" ||
        currentNode.transition.event !== event
      ) {
        return getSnapshot();
      }
      return goTo(currentNode.transition.nextStepId);
    },

    /** Resolve a QTE step and follow its outcome branch */
    resolveQte(outcome: Exclude<QteOutcome, null>): FlowMachineSnapshot {
      if (!currentNode || currentNode.transition.type !== "qte") {
        return getSnapshot();
      }
      qteOutcomes[currentNode.step.id] = outcome;
      const nextStepId =
        currentNode.transition.branches[outcome] ??
        currentNode.transition.fallbackStepId;
      return goTo(nextStepId);
    },

    /** Jump directly to any step by ID for debugging or checkpoints */
    jumpTo(stepId: string): FlowMachineSnapshot {
      const target = registry.getNode(stepId);
      if (!target) {
        throw new Error(`[${registry.sequenceId}] Unknown step "${stepId}"`);
      }
      currentNode = target;
      return getSnapshot();
    },
  };
}
