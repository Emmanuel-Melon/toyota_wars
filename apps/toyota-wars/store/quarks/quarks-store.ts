// apps/toyota-wars/store/quarks-store.ts
import { createStore } from "zustand/vanilla";
import { BatchedRenderer } from "three.quarks";

export interface QuarksStoreState {
  batchRenderer: BatchedRenderer;
  paused: boolean;
  setPaused: (paused: boolean) => void;
  updateBatch: (delta: number) => void;
  disposeBatch: () => void;
}

export function createQuarksStore(initialPaused = false) {
  const batchRenderer = new BatchedRenderer();

  return createStore<QuarksStoreState>()((set, get) => ({
    batchRenderer,
    paused: initialPaused,

    setPaused: (paused) => set({ paused }),

    updateBatch: (delta) => {
      const { paused, batchRenderer: renderer } = get();
      if (!paused) {
        renderer.update(delta);
      }
    },

    disposeBatch: () => {
      const { batchRenderer: renderer } = get();
      for (const system of Array.from(renderer.systemToBatchIndex.keys())) {
        renderer.deleteSystem(system);
      }
      for (const batch of Array.from(renderer.batches)) {
        batch.dispose();
      }
      renderer.clear();
    },
  }));
}
