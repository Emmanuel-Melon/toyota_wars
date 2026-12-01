// apps/toyota-wars/store/fx-store.ts
import { createStore } from "zustand/vanilla";
import { FxBus, type FxEventMap } from "@/lib/fx/fx.bus";

export interface FxStoreState {
  bus: FxBus;
  emitFx: <K extends keyof FxEventMap>(type: K, event: FxEventMap[K]) => void;
}

export function createFxStore(existingBus?: FxBus) {
  const bus = existingBus ?? new FxBus();

  return createStore<FxStoreState>()((_, get) => ({
    bus,
    emitFx: (type, event) => {
      get().bus.emit(type, event);
    },
  }));
}
