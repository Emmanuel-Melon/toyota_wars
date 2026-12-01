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
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import type { VehicleModelId } from "@/lib/vehicles/vehicle.types";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { createTargetsStore, type TargetsStoreState } from "./targets-store";

const TargetsStoreContext = createContext<StoreApi<TargetsStoreState> | null>(
  null,
);

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function TargetsStoreProvider({
  children,
  playerModel,
}: {
  children: ReactNode;
  playerModel: VehicleModelId;
}) {
  const combatApi = useCombatStoreApi();
  const arena = useArenaRuntime();
  const [store] = useState(() =>
    createTargetsStore({ combatApi, arena, playerModel }),
  );

  useIsomorphicLayoutEffect(() => {
    store.getState().setInputs(arena, playerModel);
  }, [arena, playerModel, store]);

  useEffect(() => {
    store.getState().connect();
    return () => store.getState().dispose();
  }, [store]);

  return (
    <TargetsStoreContext.Provider value={store}>
      {children}
    </TargetsStoreContext.Provider>
  );
}

function useTargetsStoreContext(): StoreApi<TargetsStoreState> {
  const store = useContext(TargetsStoreContext);
  if (!store) {
    throw new Error("useTargetsStore must be used inside TargetsStoreProvider");
  }
  return store;
}

export function useTargetsStore<T>(
  selector: (state: TargetsStoreState) => T,
): T {
  return useStore(useTargetsStoreContext(), selector);
}

export function useTargetsStoreApi(): StoreApi<TargetsStoreState> {
  return useTargetsStoreContext();
}
