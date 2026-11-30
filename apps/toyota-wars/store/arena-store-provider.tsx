"use client";

import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { ArenaRuntime } from "@/lib/map/arena";
import { createArenaStore, type ArenaStoreState } from "./arena-store";

const ArenaStoreContext = createContext<StoreApi<ArenaStoreState> | null>(null);

export function ArenaStoreProvider({
  children,
  arena,
}: {
  children: ReactNode;
  arena?: ArenaRuntime;
}) {
  const [store] = useState(() => createArenaStore({ initialArena: arena }));

  return (
    <ArenaStoreContext.Provider value={store}>
      {children}
    </ArenaStoreContext.Provider>
  );
}

function useArenaStoreContext(): StoreApi<ArenaStoreState> {
  const store = useContext(ArenaStoreContext);
  if (!store) {
    throw new Error("useArenaStore must be used inside ArenaStoreProvider");
  }
  return store;
}

export function useArenaStore<T>(selector: (state: ArenaStoreState) => T): T {
  return useStore(useArenaStoreContext(), selector);
}

export function useArenaStoreApi(): StoreApi<ArenaStoreState> {
  return useArenaStoreContext();
}
