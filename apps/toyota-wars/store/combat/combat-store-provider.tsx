// apps/toyota-wars/store/combat-store-provider.tsx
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
import { createCombatStore, type CombatStoreState } from "./combat-store";

const CombatStoreContext = createContext<StoreApi<CombatStoreState> | null>(
  null,
);

export function CombatStoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createCombatStore);

  useEffect(() => {
    const unsubscribe = store
      .getState()
      .roster.subscribe(() => store.getState().syncRosterSnapshot());
    store.getState().syncRosterSnapshot();

    return () => {
      unsubscribe();
      store.getState().dispose();
    };
  }, [store]);

  return (
    <CombatStoreContext.Provider value={store}>
      {children}
    </CombatStoreContext.Provider>
  );
}

function useCombatStoreContext(): StoreApi<CombatStoreState> {
  const store = useContext(CombatStoreContext);
  if (!store) {
    throw new Error("useCombatStore must be used inside CombatStoreProvider");
  }
  return store;
}

export function useCombatStore<T>(selector: (state: CombatStoreState) => T): T {
  return useStore(useCombatStoreContext(), selector);
}

export function useCombatStoreApi(): StoreApi<CombatStoreState> {
  return useCombatStoreContext();
}
