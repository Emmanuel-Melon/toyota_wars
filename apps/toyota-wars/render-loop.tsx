"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { useFrame, type RootState } from "@react-three/fiber";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import {
  getFailureState,
  stepFailureSequence,
} from "@/lib/game/failure-sequence";

export const FRAME_PHASES = [
  "missionPositions",
  "missionClock",
  "squadTargets",
  "squadCommand",
  "input",
  "playerSim",
  "collision",
  "aiSim",
  "postSimSync",
  "weapons",
  "projectiles",
  "vfx",
  "presentation",
  "camera",
  "reticles",
] as const;

export type FramePhase = (typeof FRAME_PHASES)[number];

export type GameFrameCallback = (state: RootState, delta: number) => void;

/** Phases driven by `scaledDelta = rawDelta * timeScale` (slow-mo on failure). */
const SCALED_PHASES = new Set<FramePhase>([
  "missionPositions",
  "missionClock",
  "squadTargets",
  "squadCommand",
  "input",
  "playerSim",
  "collision",
  "aiSim",
  "postSimSync",
  "weapons",
  "projectiles",
  "vfx",
]);

type FrameLoopContextValue = {
  register: (phase: FramePhase, callback: GameFrameCallback) => () => void;
  runFrame: (state: RootState, delta: number) => void;
};

const FrameLoopContext = createContext<FrameLoopContextValue | null>(null);

export function FrameLoopProvider({ children }: { children: ReactNode }) {
  const callbacks = useRef(new Map<FramePhase, Set<GameFrameCallback>>());
  const snapshots = useRef(new Map<FramePhase, GameFrameCallback[]>());

  const register = useCallback(
    (phase: FramePhase, callback: GameFrameCallback) => {
      let phaseCallbacks = callbacks.current.get(phase);
      if (!phaseCallbacks) {
        phaseCallbacks = new Set();
        callbacks.current.set(phase, phaseCallbacks);
      }
      phaseCallbacks.add(callback);

      return () => {
        phaseCallbacks?.delete(callback);
        if (phaseCallbacks?.size === 0) {
          callbacks.current.delete(phase);
          snapshots.current.delete(phase);
        }
      };
    },
    [],
  );

  const runFrame = useCallback((state: RootState, delta: number) => {
    const rawDelta = Math.min(Math.max(0, delta), 0.1);
    stepFailureSequence(rawDelta);
    const scaledDelta = rawDelta * getFailureState().timeScale;
    const instrumented = perfMetrics.isEnabled();
    const frameStart = instrumented ? performance.now() : 0;

    for (const phase of FRAME_PHASES) {
      const phaseCallbacks = callbacks.current.get(phase);
      if (!phaseCallbacks || phaseCallbacks.size === 0) continue;

      let snapshot = snapshots.current.get(phase);
      if (!snapshot) {
        snapshot = [];
        snapshots.current.set(phase, snapshot);
      }
      snapshot.length = 0;
      for (const callback of phaseCallbacks) snapshot.push(callback);

      const frameDelta = SCALED_PHASES.has(phase) ? scaledDelta : rawDelta;
      for (let i = 0; i < snapshot.length; i += 1) {
        const callback = snapshot[i];
        if (!instrumented) {
          callback(state, frameDelta);
          continue;
        }
        const callbackStart = performance.now();
        callback(state, frameDelta);
        perfMetrics.recordPhase(phase, performance.now() - callbackStart);
      }
    }

    if (instrumented) {
      perfMetrics.recordFrame(delta * 1000, performance.now() - frameStart);
    }
  }, []);

  const value = useMemo(() => ({ register, runFrame }), [register, runFrame]);

  return (
    <FrameLoopContext.Provider value={value}>
      {children}
    </FrameLoopContext.Provider>
  );
}

export function useFrameLoop() {
  const loop = useContext(FrameLoopContext);
  if (!loop)
    throw new Error("useFrameLoop must be used inside <FrameLoopProvider>");
  return loop;
}

export function useGameFrame(
  callback: GameFrameCallback,
  phase: FramePhase = "presentation",
) {
  const { register } = useFrameLoop();
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(
    () =>
      register(phase, (state, delta) => {
        callbackRef.current(state, delta);
      }),
    [phase, register],
  );
}

export function GameLoopDriver() {
  const { runFrame } = useFrameLoop();
  useFrame(runFrame);
  return null;
}
