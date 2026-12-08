// apps/toyota-wars/store/missions/mission-store-provider.tsx
"use client";

import type { ReactNode } from "react";
import type { MissionRunner, MissionSnapshot } from "@toyota/missions";
import { useGameFrame } from "@/render-loop";
import { createRunnerStoreBinding } from "../runner-store-provider";
import { createMissionStore } from "./mission-store";

const missionStoreBinding = createRunnerStoreBinding<
  MissionRunner,
  MissionSnapshot
>("Mission");

export function MissionStoreProvider({
  runner,
  children,
}: {
  runner: MissionRunner;
  children: ReactNode;
}) {
  return (
    <missionStoreBinding.RunnerStoreProvider
      runner={runner}
      createStoreFn={createMissionStore}
    >
      {children}
    </missionStoreBinding.RunnerStoreProvider>
  );
}

export const useMissionStore = missionStoreBinding.useSelector;
export const useMissionShallow = missionStoreBinding.useShallowSelector;
export const useMissionStoreApi = missionStoreBinding.useStoreApi;
export const useMissionRunner = missionStoreBinding.useRunner;

/**
 * Drives the runner from the render loop. Render once inside <Canvas>.
 * dt is clamped so a backgrounded tab doesn't fast-forward the mission clock.
 */
export function MissionClock({ paused = false }: { paused?: boolean }) {
  const updateRunner = useMissionStore((s) => s.updateRunner);

  useGameFrame((_, dt) => {
    if (!paused) updateRunner(dt);
  }, "missionClock");

  return null;
}
