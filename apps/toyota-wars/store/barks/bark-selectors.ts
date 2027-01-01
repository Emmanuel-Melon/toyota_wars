// apps/toyota-wars/store/barks/bark-selectors.ts
"use client";

import { useShallow } from "zustand/react/shallow";
import type { ResolvedBark } from "@/lib/dialog/barks.types";
import { useBarkStore } from "./bark-store-provider";

export function useActiveBark(): ResolvedBark | null {
  return useBarkStore((s) => s.activeBark);
}

export function useBarkActions() {
  return useBarkStore(
    useShallow((s) => ({
      speak: s.speak,
      speakSequence: s.speakSequence,
      cancelBanter: s.cancelBanter,
      triggerRadioBark: s.triggerRadioBark,
      triggerSquadBark: s.triggerSquadBark,
      triggerSystemBark: s.triggerSystemBark,
      dismissBark: s.dismissBark,
      resetBarks: s.resetBarks,
    })),
  );
}
