// apps/toyota-wars/store/mission-store.ts
import { createStore } from "zustand/vanilla";
import type { MissionRunner, MissionSnapshot } from "@toyota/missions";

export interface MissionStoreState extends MissionSnapshot {
  runner: MissionRunner;
  syncMissionSnapshot: () => void;
  updateMission: (dt: number) => void;
}

export function createMissionStore(runner: MissionRunner) {
  const initialSnapshot = runner.getSnapshot();

  return createStore<MissionStoreState>()((set, get) => ({
    runner,
    ...initialSnapshot,

    syncMissionSnapshot: () => {
      const next = get().runner.getSnapshot();
      set(next);
    },

    updateMission: (dt) => {
      get().runner.update(Math.min(dt, 0.1));
    },
  }));
}