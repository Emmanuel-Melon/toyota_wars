// apps/toyota-wars/store/barks/bark-store-provider.tsx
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
import { createBarkStore, type BarkStoreState } from "./bark-store";

const BarkStoreContext = createContext<StoreApi<BarkStoreState> | null>(null);

export function BarkStoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(() => createBarkStore());

  useEffect(() => {
    return () => {
      store.getState().resetBarks();
    };
  }, [store]);

  return (
    <BarkStoreContext.Provider value={store}>
      {children}
    </BarkStoreContext.Provider>
  );
}

function useBarkStoreContext(): StoreApi<BarkStoreState> {
  const store = useContext(BarkStoreContext);
  if (!store) {
    throw new Error("useBarkStore must be used inside <BarkStoreProvider>");
  }
  return store;
}

export function useBarkStore<T>(selector: (state: BarkStoreState) => T): T {
  return useStore(useBarkStoreContext(), selector);
}

export function useBarkStoreApi(): StoreApi<BarkStoreState> {
  return useBarkStoreContext();
}
