// apps/toyota-wars/feature/debug/director-debug.ts
import type {
  SpawnResolverDebugSnapshot,
  WaveDirectorSnapshot,
} from "@toyota/ai";

export type ArrivalRadarPing = {
  x: number;
  z: number;
  createdAt: number;
  expiresAt: number;
  isAmbush: boolean;
};

export type DirectorDebugReport = {
  active: boolean;
  missionId: string | null;
  director: WaveDirectorSnapshot | null;
  resolver: SpawnResolverDebugSnapshot | null;
  pendingConvoys: number;
  pendingVehicles: number;
};

const EMPTY_REPORT: DirectorDebugReport = {
  active: false,
  missionId: null,
  director: null,
  resolver: null,
  pendingConvoys: 0,
  pendingVehicles: 0,
};

let enabled = false;
let version = 0;
let report: DirectorDebugReport = EMPTY_REPORT;
const listeners = new Set<() => void>();
const arrivalPings: ArrivalRadarPing[] = [];

function notify() {
  version += 1;
  listeners.forEach((listener) => listener());
}

export const directorDebug = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getVersion: () => version,
  isEnabled: () => enabled,
  getReport: () => report,
  initializeFromLocation() {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const flag = params.get("director");
    if (flag !== null && flag !== "0" && flag !== "false") {
      directorDebug.setEnabled(true);
    }
  },
  setEnabled(next: boolean) {
    if (enabled === next) return;
    enabled = next;
    notify();
  },
  publish(next: DirectorDebugReport) {
    report = next;
    if (enabled) notify();
  },
  clear() {
    report = EMPTY_REPORT;
    arrivalPings.length = 0;
    if (enabled) notify();
  },
  addArrivalPing(x: number, z: number, durationMs = 3500, isAmbush = false) {
    const now = performance.now();
    arrivalPings.push({
      x,
      z,
      createdAt: now,
      expiresAt: now + durationMs,
      isAmbush,
    });
    if (arrivalPings.length > 8) {
      arrivalPings.shift();
    }
  },
  getActiveArrivalPings(
    nowMs = performance.now(),
  ): readonly ArrivalRadarPing[] {
    for (let i = arrivalPings.length - 1; i >= 0; i -= 1) {
      if (arrivalPings[i].expiresAt <= nowMs) {
        arrivalPings.splice(i, 1);
      }
    }
    return arrivalPings;
  },
};
