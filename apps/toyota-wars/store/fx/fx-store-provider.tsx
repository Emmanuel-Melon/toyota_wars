// apps/toyota-wars/store/fx-store-provider.tsx
"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { FxBus } from "@/lib/fx/fx.bus";
import { createFxStore, type FxStoreState } from "./fx-store";

const FxStoreContext = createContext<StoreApi<FxStoreState> | null>(null);

export function FxStoreProvider({
  children,
  bus,
}: {
  children: ReactNode;
  bus?: FxBus;
}) {
  const [store] = useState(() => createFxStore(bus));

  return (
    <FxStoreContext.Provider value={store}>{children}</FxStoreContext.Provider>
  );
}

function useFxStoreContext(): StoreApi<FxStoreState> {
  const store = useContext(FxStoreContext);
  if (!store) {
    throw new Error("useFxStore must be used inside <FxStoreProvider>");
  }
  return store;
}

export function useFxStore<T>(selector: (state: FxStoreState) => T): T {
  return useStore(useFxStoreContext(), selector);
}

export function useFxStoreApi(): StoreApi<FxStoreState> {
  return useFxStoreContext();
}
