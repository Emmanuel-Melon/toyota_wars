// apps/toyota-wars/store/tutorial/tutorial-gates-store-provider.tsx
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
  type ReactNode,
} from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import {
  createTutorialGatesStore,
  type TutorialGatesStoreInputs,
  type TutorialGatesStoreState,
} from "./tutorial-gates-store";

const TutorialGatesStoreContext =
  createContext<StoreApi<TutorialGatesStoreState> | null>(null);

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function TutorialGatesStoreProvider({
  active,
  step,
  onAdvance,
  children,
}: TutorialGatesStoreInputs & { children: ReactNode }) {
  const [store] = useState(() =>
    createTutorialGatesStore({ active, step, onAdvance }),
  );

  useIsomorphicLayoutEffect(() => {
    store.getState().setInputs({ active, step, onAdvance });
  }, [active, onAdvance, step, store]);

  useEffect(() => () => store.getState().dispose(), [store]);

  return (
    <TutorialGatesStoreContext.Provider value={store}>
      {children}
    </TutorialGatesStoreContext.Provider>
  );
}

function useTutorialGatesStoreContext(): StoreApi<TutorialGatesStoreState> {
  const store = useContext(TutorialGatesStoreContext);
  if (!store) {
    throw new Error(
      "useTutorialGatesStore must be used inside TutorialGatesStoreProvider",
    );
  }
  return store;
}

export function useTutorialGatesStore<T>(
  selector: (state: TutorialGatesStoreState) => T,
): T {
  return useStore(useTutorialGatesStoreContext(), selector);
}

export function useTutorialGatesStoreApi(): StoreApi<TutorialGatesStoreState> {
  return useTutorialGatesStoreContext();
}
