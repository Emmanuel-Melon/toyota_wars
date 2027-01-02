// components/plains/three/keyboard-navigator.tsx
"use client";

import { useEffect, useRef } from "react";
import { useGameFrame } from "@/render-loop";
import { usePlayerGates } from "@/store/player/player-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { useTutorialDriveGate } from "@/store/tutorial/tutorial-gates-selectors";
import {
  BACKWARD_KEYS,
  DRIVE_KEYS,
  FORWARD_KEYS,
  LEFT_KEYS,
  RIGHT_KEYS,
} from "../keyboard-bindings";

const DRIVE_CODE_TO_KEY: Record<string, string> = {
  KeyW: "w",
  KeyA: "a",
  KeyS: "s",
  KeyD: "d",
  ArrowUp: "arrowup",
  ArrowDown: "arrowdown",
  ArrowLeft: "arrowleft",
  ArrowRight: "arrowright",
};

const resolveDriveKey = (event: KeyboardEvent): string =>
  DRIVE_CODE_TO_KEY[event.code] ?? event.key.toLowerCase();

const hasAny = (pressed: ReadonlySet<string>, keys: readonly string[]) =>
  keys.some((key) => pressed.has(key));

/** Captures player keys and writes a drive command. Never moves a body itself. */
export function KeyboardNavigator() {
  const { playerControlsLocked } = usePlayerGates();
  const playerStoreApi = usePlayerStoreApi();
  const { forwardOnly, reportForward } = useTutorialDriveGate();
  const pressedKeys = useRef(new Set<string>());
  const lockedRef = useRef(playerControlsLocked);

  useEffect(() => {
    lockedRef.current = playerControlsLocked;
    if (playerControlsLocked) pressedKeys.current.clear();
  }, [playerControlsLocked]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (lockedRef.current) return;
      const key = resolveDriveKey(event);
      const allowedKeys = forwardOnly ? FORWARD_KEYS : DRIVE_KEYS;
      if ((allowedKeys as readonly string[]).includes(key)) {
        event.preventDefault();
        pressedKeys.current.add(key);
      }
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      pressedKeys.current.delete(resolveDriveKey(event));
      pressedKeys.current.delete(event.key.toLowerCase());
    };
    const handleBlur = () => {
      pressedKeys.current.clear();
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, [forwardOnly]);

  useGameFrame(() => {
    const state = playerStoreApi.getState();
    const command = state.playerCommand;
    if (state.playerControlsLocked) {
      pressedKeys.current.clear();
      command.current.throttle = 0;
      command.current.steer = 0;
      command.current.desiredHeading = null;
      return;
    }

    const keys = pressedKeys.current;
    const forward = hasAny(keys, FORWARD_KEYS);
    const backward = !forwardOnly && hasAny(keys, BACKWARD_KEYS);
    const left = !forwardOnly && hasAny(keys, LEFT_KEYS);
    const right = !forwardOnly && hasAny(keys, RIGHT_KEYS);

    command.current.throttle = (forward ? 1 : 0) - (backward ? 1 : 0);
    command.current.steer = (right ? 1 : 0) - (left ? 1 : 0);
    command.current.desiredHeading = null;
    if (forward) reportForward();
  }, "input");

  return null;
}
