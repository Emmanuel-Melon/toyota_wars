// apps/toyota-wars/store/mission-selectors.ts
"use client";

import { useShallow } from "zustand/react/shallow";
import type { MissionSnapshot } from "@toyota/missions";
import { useMissionStore } from "./mission-store-provider";

/** Full reactive mission snapshot for briefing and result screens. */
export function useMission(): MissionSnapshot {
  return useMissionStore(
    useShallow((s) => {
      const { runner, syncMissionSnapshot, updateMission, ...snapshot } = s;
      void runner;
      void syncMissionSnapshot;
      void updateMission;
      return snapshot as MissionSnapshot;
    }),
  );
}

/** Narrow selector for HUD components so clock/objective ticks don't re-render unrelated UI. */
export function useMissionHud() {
  return useMissionStore(
    useShallow((s) => ({
      status: s.status,
      elapsed: s.elapsed,
      objectives: s.objectives,
    })),
  );
}

export function useMissionOutcome() {
  return useMissionStore(
    useShallow((s) => ({
      status: s.status,
      result: s.result,
    })),
  );
}