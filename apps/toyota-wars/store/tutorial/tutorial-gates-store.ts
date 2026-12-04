// apps/toyota-wars/store/tutorial/tutorial-gates-store.ts
import { createStore, type StoreApi } from "zustand/vanilla";
import {
  getTutorialCapabilities,
  TUTORIAL_ADVANCE_DELAY_MS,
  TUTORIAL_SHOTS_REQUIRED,
  TUTORIAL_STEP_COMMAND,
  TUTORIAL_STEP_FIRE,
  TUTORIAL_STEP_FORMATION,
  TUTORIAL_STEP_MOVE,
  UNRESTRICTED_CAPABILITIES,
  type TutorialCapabilities,
} from "@/feature/game/tutorial/tutorial-steps";

export type TutorialGatesStoreInputs = {
  active: boolean;
  step: number;
  onAdvance: () => void;
};

export type TutorialGatesStoreState = {
  active: boolean;
  step: number;
  capabilities: TutorialCapabilities;
  shotsFired: number;
  setInputs: (inputs: TutorialGatesStoreInputs) => void;
  resetTransientState: () => void;
  reportForward: () => void;
  reportShot: () => void;
  reportCommand: () => void;
  reportFormation: () => void;
  dispose: () => void;
};

export function createTutorialGatesStore(
  inputs: TutorialGatesStoreInputs,
): StoreApi<TutorialGatesStoreState> {
  let onAdvance = inputs.onAdvance;
  let completed = false;
  let advanceTimer: ReturnType<typeof setTimeout> | null = null;

  const capabilitiesFor = (active: boolean, step: number) =>
    active ? getTutorialCapabilities(step) : UNRESTRICTED_CAPABILITIES;

  return createStore<TutorialGatesStoreState>((set, get) => {
    const clearAdvanceTimer = () => {
      if (advanceTimer === null) return;
      clearTimeout(advanceTimer);
      advanceTimer = null;
    };

    const completeStep = () => {
      if (completed) return;
      completed = true;
      const advance = onAdvance;
      advanceTimer = setTimeout(() => {
        advanceTimer = null;
        advance();
      }, TUTORIAL_ADVANCE_DELAY_MS);
    };

    const resetTransientState = () => {
      clearAdvanceTimer();
      completed = false;
      set({ shotsFired: 0 });
    };

    return {
      active: inputs.active,
      step: inputs.step,
      capabilities: capabilitiesFor(inputs.active, inputs.step),
      shotsFired: 0,
      setInputs: (next) => {
        onAdvance = next.onAdvance;
        const activeChanged = next.active !== get().active;
        const stepChanged = next.step !== get().step;
        if (!activeChanged && !stepChanged) return;
        set({
          active: next.active,
          step: next.step,
          capabilities: capabilitiesFor(next.active, next.step),
        });
        get().resetTransientState();
      },
      resetTransientState,
      reportForward: () => {
        const { active, step } = get();
        if (!active || step !== TUTORIAL_STEP_MOVE) return;
        completeStep();
      },
      reportShot: () => {
        const { active, step, shotsFired } = get();
        if (!active || step !== TUTORIAL_STEP_FIRE) return;
        const next = shotsFired + 1;
        set({ shotsFired: next });
        if (next >= TUTORIAL_SHOTS_REQUIRED) completeStep();
      },
      reportCommand: () => {
        const { active, step } = get();
        if (!active || step !== TUTORIAL_STEP_COMMAND) return;
        completeStep();
      },
      reportFormation: () => {
        const { active, step } = get();
        if (!active || step !== TUTORIAL_STEP_FORMATION) return;
        completeStep();
      },
      dispose: clearAdvanceTimer,
    };
  });
}
