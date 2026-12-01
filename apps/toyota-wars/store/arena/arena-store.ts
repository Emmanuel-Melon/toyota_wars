import { createStore, type StoreApi } from "zustand/vanilla";
import {
  createArenaRuntime,
  DEFAULT_ARENA,
  type ArenaRuntime,
  type ArenaSource,
} from "@/lib/map/arena";

export type ArenaStoreState = {
  arena: ArenaRuntime;
  setArenaSource: (source: ArenaSource) => void;
  resetArena: () => void;
};

export function createArenaStore({
  initialArena = createArenaRuntime(DEFAULT_ARENA),
}: {
  initialArena?: ArenaRuntime;
} = {}): StoreApi<ArenaStoreState> {
  return createStore<ArenaStoreState>((set) => ({
    arena: initialArena,
    setArenaSource: (source) => set({ arena: createArenaRuntime(source) }),
    resetArena: () => set({ arena: createArenaRuntime(DEFAULT_ARENA) }),
  }));
}
