// apps/toyota-wars/store/drone-signal/drone-signal-store.ts
"use client";

import { create } from "zustand";

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

type DroneSignalState = {
  /** 0..1 jamming from world sources (enemy jammers, interference zones). */
  spatialJam: number;
  /** 0..1 jamming forced by mission scripts / directors. */
  scriptedJam: number;
  /** Effective level the overlay reads: max(spatial, scripted). */
  jammingLevel: number;
  setSpatialJam: (level: number) => void;
  setScriptedJam: (level: number) => void;
  reset: () => void;
};

export const useDroneSignal = create<DroneSignalState>()((set) => {
  const apply = (patch: Partial<DroneSignalState>) =>
    set((state) => {
      const spatialJam =
        patch.spatialJam !== undefined
          ? clamp01(patch.spatialJam)
          : state.spatialJam;
      const scriptedJam =
        patch.scriptedJam !== undefined
          ? clamp01(patch.scriptedJam)
          : state.scriptedJam;
      const jammingLevel = Math.max(spatialJam, scriptedJam);
      if (
        spatialJam === state.spatialJam &&
        scriptedJam === state.scriptedJam &&
        jammingLevel === state.jammingLevel
      ) {
        return state;
      }
      return { spatialJam, scriptedJam, jammingLevel };
    });

  return {
    spatialJam: 0,
    scriptedJam: 0,
    jammingLevel: 0,
    setSpatialJam: (level) => apply({ spatialJam: level }),
    setScriptedJam: (level) => apply({ scriptedJam: level }),
    reset: () => apply({ spatialJam: 0, scriptedJam: 0 }),
  };
});

export function resetDroneSignal(): void {
  useDroneSignal.getState().reset();
}
