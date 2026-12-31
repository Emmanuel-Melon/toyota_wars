"use client";

import { useEffect, useSyncExternalStore } from "react";

const PEEK_TAP_DURATION_MS = 5000;

let tabHeld = false;
let tapPeeking = false;
let tapTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function getSnapshot(): boolean {
  return tabHeld || tapPeeking;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

let refCount = 0;
let attached = false;

function handleKeyDown(event: KeyboardEvent) {
  if (isEditableTarget(event.target)) return;

  if (event.key === "Tab") {
    event.preventDefault();
    if (!tabHeld) {
      tabHeld = true;
      notify();
    }
    return;
  }

  if (
    !event.repeat &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.altKey &&
    event.key.toLowerCase() === "o"
  ) {
    if (tapTimer) {
      clearTimeout(tapTimer);
      tapTimer = null;
    }
    if (tapPeeking) {
      tapPeeking = false;
      notify();
    } else {
      tapPeeking = true;
      notify();
      tapTimer = setTimeout(() => {
        tapTimer = null;
        tapPeeking = false;
        notify();
      }, PEEK_TAP_DURATION_MS);
    }
  }
}

function handleKeyUp(event: KeyboardEvent) {
  if (event.key === "Tab" && tabHeld) {
    tabHeld = false;
    notify();
  }
}

function handleBlur() {
  if (tabHeld) {
    tabHeld = false;
    notify();
  }
}

function attachListeners() {
  if (attached || typeof window === "undefined") return;
  attached = true;
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("keyup", handleKeyUp);
  window.addEventListener("blur", handleBlur);
}

function detachListeners() {
  if (!attached || typeof window === "undefined") return;
  attached = false;
  window.removeEventListener("keydown", handleKeyDown);
  window.removeEventListener("keyup", handleKeyUp);
  window.removeEventListener("blur", handleBlur);
  if (tapTimer) {
    clearTimeout(tapTimer);
    tapTimer = null;
  }
  tabHeld = false;
  tapPeeking = false;
}

/**
 * Shared HUD peek state: hold `Tab` or tap `O` to temporarily reveal
 * collapsed objectives, contextual health bar, and full squad telemetry.
 */
export function useHudPeek(): boolean {
  useEffect(() => {
    refCount += 1;
    attachListeners();
    return () => {
      refCount = Math.max(0, refCount - 1);
      if (refCount === 0) detachListeners();
    };
  }, []);

  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
