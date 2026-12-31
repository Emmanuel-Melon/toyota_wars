// apps/toyota-wars/store/missions/mission-selectors.ts
"use client";

import type { MissionSnapshot } from "@toyota/missions";
import { useMissionStore, useMissionStoreApi } from "./mission-store-provider";
import { usePickStoreKeys } from "../store-selectors";

const FULL_SNAPSHOT_KEYS = [
  "status",
  "mission",
  "elapsed",
  "zones",
  "objectives",
  "activeObjective",
  "directives",
  "result",
  "notice",
] as const;

const HUD_KEYS = ["status", "elapsed", "objectives"] as const;
const OUTCOME_KEYS = ["status", "result"] as const;

/** Full mission snapshot for briefing and result screens. */
export function useMission(): MissionSnapshot {
  return usePickStoreKeys(useMissionStoreApi(), FULL_SNAPSHOT_KEYS);
}

/** Narrow selector for HUD components. */
export function useMissionHud() {
  return usePickStoreKeys(useMissionStoreApi(), HUD_KEYS);
}

/** Narrow selector for squad orchestration (ignores 1 Hz elapsed clock ticks). */
export function useMissionDirectives() {
  return useMissionStore((s) => s.directives);
}

/** Outcome selector for end-of-mission screens. */
export function useMissionOutcome() {
  return usePickStoreKeys(useMissionStoreApi(), OUTCOME_KEYS);
}
