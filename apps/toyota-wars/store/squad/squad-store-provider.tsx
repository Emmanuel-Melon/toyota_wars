// apps/toyota-wars/store/squad-store-provider.tsx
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
import {
  createSquadStore,
  type SquadState,
  type SquadStoreState,
} from "./squad-store";

const SquadStoreContext = createContext<StoreApi<SquadStoreState> | null>(null);

export function SquadStoreProvider({
  value,
  children,
}: {
  value: SquadState;
  children: ReactNode;
}) {
  const [store] = useState(() => createSquadStore(value));

  useEffect(() => {
    store.getState().syncSquadState(value);
  }, [store, value]);

  return (
    <SquadStoreContext.Provider value={store}>
      {children}
    </SquadStoreContext.Provider>
  );
}

function useSquadStoreContext(): StoreApi<SquadStoreState> {
  const store = useContext(SquadStoreContext);
  if (!store) {
    throw new Error("useSquadStore must be used within a <SquadStoreProvider>");
  }
  return store;
}

export function useSquadStore<T>(selector: (state: SquadStoreState) => T): T {
  return useStore(useSquadStoreContext(), selector);
}

export function useSquadStoreApi(): StoreApi<SquadStoreState> {
  return useSquadStoreContext();
}
