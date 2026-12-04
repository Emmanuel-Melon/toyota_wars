// apps/toyota-wars/store/tutorial/tutorial-gates-selectors.ts
"use client";

import { useShallow } from "zustand/react/shallow";
import { useTutorialGatesStore } from "./tutorial-gates-store-provider";

export function useTutorialDriveGate() {
  return useTutorialGatesStore(
    useShallow((state) => ({
      forwardOnly: state.capabilities.forwardOnly,
      reportForward: state.reportForward,
    })),
  );
}

export function useTutorialFireGate() {
  return useTutorialGatesStore(
    useShallow((state) => ({
      canFire: state.capabilities.canFire,
      reportShot: state.reportShot,
    })),
  );
}

export function useTutorialSquadGates() {
  return useTutorialGatesStore(
    useShallow((state) => ({
      canCommand: state.capabilities.canCommand,
      canFormation: state.capabilities.canFormation,
      reportCommand: state.reportCommand,
      reportFormation: state.reportFormation,
    })),
  );
}

export function useTutorialReportCommand() {
  return useTutorialGatesStore((state) => state.reportCommand);
}

export function useTutorialReportFormation() {
  return useTutorialGatesStore((state) => state.reportFormation);
}

export function useTutorialShotsFired() {
  return useTutorialGatesStore((state) => state.shotsFired);
}
