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
  if (bark.kind === "radio") return 2; // Squad chatter
  return 1; // System feedback
}

export interface BarkStoreState {
  activeBark: ResolvedBark | null;
  speak: (bark: ResolvedBark | null) => boolean;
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

  const clearTimer = () => {
    if (dismissTimer !== null) {
      clearTimeout(dismissTimer);
      dismissTimer = null;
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

      clearTimer();
      set({ activeBark: bark });

      dismissTimer = setTimeout(() => {
        dismissTimer = null;
        set({ activeBark: null });
      }, bark.durationMs + BARK_EXIT_BUFFER_MS);

      return true;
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
      clearTimer();
      set({ activeBark: null });
    },

    resetBarks: () => {
      clearTimer();
      radioResolver.reset();
      squadResolver.reset();
      systemResolver.reset();
      set({ activeBark: null });
    },
  }));
}
