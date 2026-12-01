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
import type { CameraMode } from "@/feature/camera/camera.types";
import { useCombatRadarOnline } from "@/store/combat/combat-selectors";
import {
  createCameraModeStore,
  type CameraModeStoreState,
} from "./camera-mode-store";

const CameraModeStoreContext =
  createContext<StoreApi<CameraModeStoreState> | null>(null);

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

export function CameraModeStoreProvider({
  children,
  initialMode = "chase",
}: {
  children: ReactNode;
  initialMode?: CameraMode;
}) {
  const radarOnline = useCombatRadarOnline();
  const [store] = useState(() =>
    createCameraModeStore({ initialMode, radarOnline }),
  );

  useIsomorphicLayoutEffect(() => {
    store.getState().setInputs({ radarOnline });
  }, [radarOnline, store]);

  return (
    <CameraModeStoreContext.Provider value={store}>
      {children}
    </CameraModeStoreContext.Provider>
  );
}

function useCameraModeStoreContext(): StoreApi<CameraModeStoreState> {
  const store = useContext(CameraModeStoreContext);
  if (!store) {
    throw new Error(
      "useCameraModeStore must be used inside CameraModeStoreProvider",
    );
  }
  return store;
}

export function useCameraModeStore<T>(
  selector: (state: CameraModeStoreState) => T,
): T {
  return useStore(useCameraModeStoreContext(), selector);
}

export function useCameraModeStoreApi(): StoreApi<CameraModeStoreState> {
  return useCameraModeStoreContext();
}
