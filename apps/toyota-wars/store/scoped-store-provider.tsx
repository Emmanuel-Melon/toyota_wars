// apps/toyota-wars/store/scoped-store-provider.tsx
"use client";

import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import type { StoreApi } from "zustand/vanilla";

export function createScopedStoreBinding<TState extends object>(
  featureName: string,
) {
  const StoreContext = createContext<StoreApi<TState> | null>(null);

  function ScopedStoreProvider({
    createStoreFn,
    children,
  }: {
    createStoreFn: () => StoreApi<TState>;
    children: ReactNode;
  }) {
    const [store] = useState(createStoreFn);

    return (
      <StoreContext.Provider value={store}>{children}</StoreContext.Provider>
    );
  }

  function useStoreApi(): StoreApi<TState> {
    const store = useContext(StoreContext);
    if (!store) {
      throw new Error(
        `use${featureName}Store must be used inside <${featureName}StoreProvider>`,
      );
    }
    return store;
  }

  function useSelector<TSelected>(
    selector: (state: TState) => TSelected,
  ): TSelected {
    return useStore(useStoreApi(), selector);
  }

  function useShallowSelector<TSelected>(
    selector: (state: TState) => TSelected,
  ): TSelected {
    return useStore(useStoreApi(), useShallow(selector));
  }

  return {
    ScopedStoreProvider,
    useStoreApi,
    useSelector,
    useShallowSelector,
  };
}