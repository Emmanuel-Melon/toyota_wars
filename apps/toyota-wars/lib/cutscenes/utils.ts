// apps/toyota-wars/lib/cutscenes/utils.ts
import type {
  FlowNode,
  FlowStep,
  FlowTransition,
  MissionBeat,
} from "./cutscene.types";

export const autoNext = (nextStepId?: string): FlowTransition => ({
  type: "auto",
  nextStepId,
});

export const onEvent = (
  event: string,
  nextStepId?: string,
): FlowTransition => ({
  type: "event",
  event,
  nextStepId,
});

export const onQte = (
  branches: {
    success: string;
    failure: string;
    skipped?: string;
  },
  fallbackStepId = branches.failure,
): FlowTransition => ({
  type: "qte",
  branches,
  fallbackStepId,
});

export function createStepRegistry<const TSteps extends readonly FlowStep[]>(
  steps: TSteps,
) {
  type StepId = TSteps[number]["id"];
  const map = new Map<string, TSteps[number]>();

  for (const item of steps) {
    if (map.has(item.id)) {
      throw new Error(`Duplicate flow step id "${item.id}"`);
    }
    map.set(item.id, item);
  }

  return {
    get<TId extends StepId>(id: TId): Extract<TSteps[number], { id: TId }> {
      const found = map.get(id);
      if (!found) {
        throw new Error(`Unknown flow step id "${id}"`);
      }
      return found as Extract<TSteps[number], { id: TId }>;
    },
    has: (id: string): boolean => map.has(id),
    all: (): readonly TSteps[number][] => steps,
  };
}

export const node = (
  beat: MissionBeat,
  step: FlowStep,
  transition: FlowTransition,
): FlowNode => ({
  beat,
  step,
  transition,
});
