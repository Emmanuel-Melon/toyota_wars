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
import { useArena } from "@/context/arena-context";
import { useCameraMode } from "@/context/camera-mode-context";
import { isRoamMode } from "@/feature/camera/camera.types";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";
import { useCombatStoreApi } from "@/store/combat-store-provider";
import { useTargetsStoreApi } from "@/store/targets-store-provider";
import { createPlayerStore, type PlayerStoreState } from "./player-store";

const PlayerStoreContext = createContext<StoreApi<PlayerStoreState> | null>(
  null,
);

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function PlayerStoreProvider({
  children,
  paused,
  loadout,
}: {
  children: ReactNode;
  paused: boolean;
  loadout: VehicleLoadout;
}) {
  const combatApi = useCombatStoreApi();
  const targetsApi = useTargetsStoreApi();
  const arena = useArena();
  const { mode: cameraMode } = useCameraMode();
  const { phase: flowPhase } = useMissionFlow();
  const roamActive = isRoamMode(cameraMode);
  const flowInputLocked = flowPhase !== "gameplay";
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
    throw new Error(
      "usePlayerStore must be used inside PlayerStoreProvider",
    );
  }
  return store;
}

export function usePlayerStore<T>(selector: (state: PlayerStoreState) => T): T {
  return useStore(usePlayerStoreContext(), selector);
}

export function usePlayerStoreApi(): StoreApi<PlayerStoreState> {
  return usePlayerStoreContext();
}
