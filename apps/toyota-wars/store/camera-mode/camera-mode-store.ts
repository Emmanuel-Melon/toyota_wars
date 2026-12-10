import { createStore, type StoreApi } from "zustand/vanilla";
import {
  nextCameraMode,
  type CameraMode,
} from "@/feature/camera/camera.types";
import { isDroneMode } from "@/feature/drone/drone.types";

export type CameraModeStoreState = {
  mode: CameraMode;
  setMode: (mode: CameraMode) => void;
  cycleMode: () => void;
  setInputs: (inputs: { radarOnline: boolean }) => void;
};

function resolveMode(mode: CameraMode, radarOnline: boolean): CameraMode {
  return !radarOnline && isDroneMode(mode) ? "chase" : mode;
}

export function createCameraModeStore({
  initialMode = "chase",
  radarOnline,
}: {
  initialMode?: CameraMode;
  radarOnline: boolean;
}): StoreApi<CameraModeStoreState> {
  let currentRadarOnline = radarOnline;

  return createStore<CameraModeStoreState>((set) => ({
    mode: resolveMode(initialMode, radarOnline),
    setMode: (candidate) =>
      set({ mode: resolveMode(candidate, currentRadarOnline) }),
    cycleMode: () =>
      set((state) => ({
        mode: resolveMode(nextCameraMode(state.mode), currentRadarOnline),
      })),
    setInputs: ({ radarOnline: nextRadarOnline }) => {
      const radarChanged = nextRadarOnline !== currentRadarOnline;
      currentRadarOnline = nextRadarOnline;
      if (!radarChanged) return;
      set((state) => {
        const mode = resolveMode(state.mode, currentRadarOnline);
        return mode === state.mode ? state : { mode };
      });
    },
  }));
}
