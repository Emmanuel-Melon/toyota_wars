// apps/toyota-wars/store/barks/bark-store.ts
import { createStore } from "zustand/vanilla";
import barkData from "@/data/dialog/barks.json";
import squadBarkData from "@/data/dialog/squad-barks.json";
import systemBarkData from "@/data/dialog/system-barks.json";
import {
  createBarkResolver,
  createSystemBarkResolver,
} from "@/lib/dialog/bark.resolver";
import type {
  RadioBarkPickOptions,
  ResolvedBanterStep,
  ResolvedBark,
  SystemBarkPickOptions,
} from "@/lib/dialog/barks.types";

type RadioTriggerKey = keyof typeof barkData.triggers & string;
type SquadTriggerKey = keyof typeof squadBarkData.triggers & string;
type SystemTriggerKey = keyof typeof systemBarkData.triggers & string;

const BARK_EXIT_BUFFER_MS = 400;

function getBarkPriority(bark: ResolvedBark): number {
  if (bark.kind === "system" && bark.category === "prompt") return 3;
  if (bark.kind === "radio" && bark.channel === "command") return 3; // HQ overrides squad chatter
  if (bark.kind === "radio" && bark.isBanter) return 1; // Ambient crew banter yields to combat & HQ
  if (bark.kind === "radio") return 2; // Combat / tactical squad chatter
  return 1; // System feedback
}

export interface BarkStoreState {
  activeBark: ResolvedBark | null;
  speak: (bark: ResolvedBark | null) => boolean;
  speakSequence: (steps: readonly ResolvedBanterStep[]) => boolean;
  cancelBanter: () => void;
  triggerRadioBark: (
    trigger: RadioTriggerKey,
    options?: RadioBarkPickOptions,
  ) => boolean;
  triggerSquadBark: (
    trigger: SquadTriggerKey,
    options?: RadioBarkPickOptions,
  ) => boolean;
  triggerSystemBark: (
    trigger: SystemTriggerKey,
    options?: SystemBarkPickOptions,
  ) => boolean;
  dismissBark: () => void;
  resetBarks: () => void;
}

export function createBarkStore() {
  const radioResolver = createBarkResolver({
    data: barkData,
    globalCooldownMs: 8000,
  });

  const squadResolver = createBarkResolver({
    data: squadBarkData,
    globalCooldownMs: 5000,
  });

  const systemResolver = createSystemBarkResolver({
    data: systemBarkData,
    globalCooldownMs: 1500,
  });

  let dismissTimer: ReturnType<typeof setTimeout> | null = null;
  let sequenceTimer: ReturnType<typeof setTimeout> | null = null;
  let sequenceToken = 0;

  const clearDismissTimer = () => {
    if (dismissTimer !== null) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
    }
  };

  const clearSequenceTimer = () => {
    sequenceToken += 1;
    if (sequenceTimer !== null) {
      clearTimeout(sequenceTimer);
      sequenceTimer = null;
    }
  };

  return createStore<BarkStoreState>()((set, get) => ({
    activeBark: null,

    speak: (bark) => {
      if (!bark) return false;
      const current = get().activeBark;
      if (current && getBarkPriority(bark) < getBarkPriority(current)) {
        return false;
      }

      clearSequenceTimer();
      clearDismissTimer();
      set({ activeBark: bark });

      dismissTimer = setTimeout(() => {
        dismissTimer = null;
        set({ activeBark: null });
      }, bark.durationMs + BARK_EXIT_BUFFER_MS);

      return true;
    },

    speakSequence: (steps) => {
      if (steps.length === 0) return false;
      // Do not interrupt any active bark or ongoing sequence with ambient banter.
      if (get().activeBark !== null || sequenceTimer !== null) {
        return false;
      }

      clearDismissTimer();
      clearSequenceTimer();
      const token = sequenceToken;

      const playStep = (index: number) => {
        if (token !== sequenceToken) return;
        const step = steps[index];
        if (!step) {
          set({ activeBark: null });
          return;
        }

        set({ activeBark: step.bark });

        const isLast = index >= steps.length - 1;
        if (isLast) {
          dismissTimer = setTimeout(() => {
            if (token !== sequenceToken) return;
            dismissTimer = null;
            set({ activeBark: null });
          }, step.bark.durationMs + BARK_EXIT_BUFFER_MS);
          return;
        }

        // Briefly clear between speakers so CaptionBlock animates the speaker turn cleanly.
        dismissTimer = setTimeout(() => {
          if (token !== sequenceToken) return;
          dismissTimer = null;
          set({ activeBark: null });
          sequenceTimer = setTimeout(() => {
            sequenceTimer = null;
            playStep(index + 1);
          }, step.pauseAfterMs);
        }, step.bark.durationMs);
      };

      playStep(0);
      return true;
    },

    cancelBanter: () => {
      const current = get().activeBark;
      clearSequenceTimer();
      if (current && current.kind === "radio" && current.isBanter) {
        clearDismissTimer();
        set({ activeBark: null });
      }
    },

    triggerRadioBark: (trigger, options) => {
      const picked = radioResolver.pick(trigger, options);
      return get().speak(picked);
    },

    triggerSquadBark: (trigger, options) => {
      const picked = squadResolver.pick(trigger, options);
      return get().speak(picked);
    },

    triggerSystemBark: (trigger, options) => {
      const picked = systemResolver.pick(trigger, options);
      return get().speak(picked);
    },

    dismissBark: () => {
      clearSequenceTimer();
      clearDismissTimer();
      set({ activeBark: null });
    },

    resetBarks: () => {
      clearSequenceTimer();
      clearDismissTimer();
      radioResolver.reset();
      squadResolver.reset();
      systemResolver.reset();
      set({ activeBark: null });
    },
  }));
}
