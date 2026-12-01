// apps/toyota-wars/store/quarks-store-provider.tsx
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
import { useThree } from "@react-three/fiber";
import { useGameFrame } from "@/render-loop";
import { createQuarksStore, type QuarksStoreState } from "./quarks-store";

const QuarksStoreContext = createContext<StoreApi<QuarksStoreState> | null>(
  null,
);

export function QuarksStoreProvider({
  children,
  paused = false,
}: {
  children: ReactNode;
  paused?: boolean;
}) {
  const [store] = useState(() => createQuarksStore(paused));
  const scene = useThree((state) => state.scene);

  useEffect(() => {
    store.getState().setPaused(paused);
  }, [store, paused]);

  useGameFrame((_, delta) => {
    store.getState().updateBatch(delta);
  }, "vfx");

  useEffect(() => {
    const { batchRenderer, disposeBatch } = store.getState();
    scene.add(batchRenderer);
    return () => {
      disposeBatch();
      scene.remove(batchRenderer);
    };
  }, [store, scene]);

  return (
    <QuarksStoreContext.Provider value={store}>
      {children}
    </QuarksStoreContext.Provider>
  );
}

function useQuarksStoreContext(): StoreApi<QuarksStoreState> {
  const store = useContext(QuarksStoreContext);
  if (!store) {
    throw new Error("useQuarksStore must be used inside <QuarksStoreProvider>");
  }
  return store;
}

export function useQuarksStore<T>(selector: (state: QuarksStoreState) => T): T {
  return useStore(useQuarksStoreContext(), selector);
}

export function useQuarksStoreApi(): StoreApi<QuarksStoreState> {
  return useQuarksStoreContext();
}
