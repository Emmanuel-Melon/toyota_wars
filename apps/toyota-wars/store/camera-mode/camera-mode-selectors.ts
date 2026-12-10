"use client";

import { useShallow } from "zustand/react/shallow";
import { useCameraModeStore } from "./camera-mode-store-provider";
import { isDroneMode, isRoamMode } from "@/feature/drone/drone.types";

export function useCameraModeValue() {
  return useCameraModeStore((state) => state.mode);
}

export function useCameraModeActions() {
  return useCameraModeStore(
    useShallow((state) => ({
      setMode: state.setMode,
      cycleMode: state.cycleMode,
    })),
  );
}

export function useRoamActive() {
  return useCameraModeStore((state) => isRoamMode(state.mode));
}

export function useDroneCameraActive() {
  return useCameraModeStore((state) => isDroneMode(state.mode));
}
