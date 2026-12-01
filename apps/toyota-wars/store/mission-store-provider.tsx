// apps/toyota-wars/store/mission-store-provider.tsx
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { useGameFrame } from "@/render-loop";
import type { MissionRunner } from "@toyota/missions";
import {
  createMissionStore,
  type MissionStoreState,
} from "./mission-store";

const MissionStoreContext = createContext<StoreApi<MissionStoreState> | null>(
  null,
);

export function MissionStoreProvider({
  runner,
  children,
}: {
  runner: MissionRunner;
  children: ReactNode;
}) {
  const [store] = useState(() => createMissionStore(runner));

  useEffect(() => {
    const currentRunner = store.getState().runner;
    const unsubscribe = currentRunner.subscribe(() => {
      store.getState().syncMissionSnapshot();
    });
    store.getState().syncMissionSnapshot();

    return () => {
      unsubscribe();
    };
  }, [store]);

  return (
    <MissionStoreContext.Provider value={store}>
      {children}
    </MissionStoreContext.Provider>
  );
}

function useMissionStoreContext(): StoreApi<MissionStoreState> {
  const store = useContext(MissionStoreContext);
  if (!store) {
    throw new Error(
      "useMissionStore must be used inside <MissionStoreProvider>",
    );
  }
  return store;
}

export function useMissionStore<T>(
  selector: (state: MissionStoreState) => T,
): T {
  return useStore(useMissionStoreContext(), selector);
}

export function useMissionStoreApi(): StoreApi<MissionStoreState> {
  return useMissionStoreContext();
}

export function useMissionRunner(): MissionRunner {
  return useMissionStore((s) => s.runner);
}

/**
 * Drives the runner from the render loop. Render once inside <Canvas>.
 * dt is clamped so a backgrounded tab doesn't fast-forward the mission clock.
 */
export function MissionClock({ paused = false }: { paused?: boolean }) {
  const updateMission = useMissionStore((s) => s.updateMission);

  useGameFrame((_, dt) => {
    if (!paused) updateMission(dt);
  }, "missionClock");

  return null;
}