"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { DRONE_ROAM_CONFIG } from "../drone.config";
import type { DroneRoamInput, DroneRoamState } from "../drone.types";

type StreamFocus = {
  readonly position: {
    readonly x: number;
    readonly z: number;
  };
};

export type DroneCommandKind = "move" | "attack" | "type63" | "mark";

export type DroneCommandRequest = {
  kind: DroneCommandKind;
  seq: number;
};

type DroneRoamContextValue = {
  state: DroneRoamState;
  input: DroneRoamInput;
  streamingFocus: StreamFocus;
  commandRequest: DroneCommandRequest | null;
  requestCommand: (kind: DroneCommandKind) => void;
  rotate: (steps?: number) => void;
  clearCommandRequest: () => void;
  reset: (source: {
    readonly x: number;
    readonly z: number;
    readonly heading: number;
  }) => void;
};

const DroneRoamContext = createContext<DroneRoamContextValue | null>(null);

export function DroneRoamProvider({ children }: { children: ReactNode }) {
  const stateRef = useRef<DroneRoamState>({
    x: 0,
    z: 0,
    altitude: DRONE_ROAM_CONFIG.initialAltitude,
    heading: 0,
  });
  const inputRef = useRef<DroneRoamInput>({ forward: 0, strafe: 0, lift: 0 });
  const commandSequenceRef = useRef(0);
  const [commandRequest, setCommandRequest] =
    useState<DroneCommandRequest | null>(null);
  const streamingFocus = useMemo<StreamFocus>(
    () => ({
      get position() {
        return stateRef.current;
      },
    }),
    [],
  );

  const requestCommand = useCallback((kind: DroneCommandKind) => {
    commandSequenceRef.current += 1;
    setCommandRequest({ kind, seq: commandSequenceRef.current });
  }, []);

  const clearCommandRequest = useCallback(() => {
    setCommandRequest(null);
  }, []);

  const rotate = useCallback((steps = 1) => {
    const state = stateRef.current;
    const quarterTurn = Math.PI / 2;
    state.heading = state.heading + quarterTurn * steps;
  }, []);

  const reset = useMemo(
    () =>
      (source: {
        readonly x: number;
        readonly z: number;
        readonly heading: number;
      }) => {
        const state = stateRef.current;
        state.x = source.x;
        state.z = source.z;
        state.altitude = DRONE_ROAM_CONFIG.initialAltitude;
        state.heading = source.heading;
        inputRef.current.forward = 0;
        inputRef.current.strafe = 0;
        inputRef.current.lift = 0;
      },
    [],
  );

  const value = useMemo<DroneRoamContextValue>(
    () => ({
      state: stateRef.current,
      input: inputRef.current,
      streamingFocus,
      commandRequest,
      requestCommand,
      rotate,
      clearCommandRequest,
      reset,
    }),
    [
      streamingFocus,
      commandRequest,
      requestCommand,
      rotate,
      clearCommandRequest,
      reset,
    ],
  );

  return (
    <DroneRoamContext.Provider value={value}>
      {children}
    </DroneRoamContext.Provider>
  );
}

export function useDroneRoam(): DroneRoamContextValue {
  const ctx = useContext(DroneRoamContext);
  if (!ctx) {
    throw new Error("useDroneRoam must be used within <DroneRoamProvider>");
  }
  return ctx;
}
