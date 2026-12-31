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
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useRoamActive } from "@/store/camera-mode/camera-mode-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { useTargetsStoreApi } from "@/store/targets/targets-store-provider";
import { createPlayerStore, type PlayerStoreState } from "./player-store";

const PlayerStoreContext = createContext<StoreApi<PlayerStoreState> | null>(
  null,
);

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function PlayerStoreProvider({
  children,
  paused,
  inputLocked = false,
  loadout,
}: {
  children: ReactNode;
  paused: boolean;
  inputLocked?: boolean;
  loadout: VehicleLoadout;
}) {
  const combatApi = useCombatStoreApi();
  const targetsApi = useTargetsStoreApi();
  const arena = useArenaRuntime();
  const roamActive = useRoamActive();
  const { phase: flowPhase } = useMissionFlow();
  const flowInputLocked = flowPhase !== "gameplay" || inputLocked;
  const [store] = useState(() =>
    createPlayerStore({
      combatApi,
      targetsApi,
      arena,
      loadout,
      paused,
      roamActive,
      flowInputLocked,
    }),
  );

  useIsomorphicLayoutEffect(() => {
    store.getState().setInputs({
      arena,
      loadout,
      paused,
      roamActive,
      flowInputLocked,
    });
  }, [arena, flowInputLocked, loadout, paused, roamActive, store]);

  useEffect(() => {
    store.getState().connect();
    return () => store.getState().dispose();
  }, [store]);

  return (
    <PlayerStoreContext.Provider value={store}>
      {children}
    </PlayerStoreContext.Provider>
  );
}

function usePlayerStoreContext(): StoreApi<PlayerStoreState> {
  const store = useContext(PlayerStoreContext);
  if (!store) {
    throw new Error("usePlayerStore must be used inside PlayerStoreProvider");
  }
  return store;
}

export function usePlayerStore<T>(selector: (state: PlayerStoreState) => T): T {
  return useStore(usePlayerStoreContext(), selector);
}

export function usePlayerStoreApi(): StoreApi<PlayerStoreState> {
  return usePlayerStoreContext();
}
