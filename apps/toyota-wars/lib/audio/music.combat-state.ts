// apps/toyota-wars/lib/audio/music.combat-state.ts
import { useSyncExternalStore } from "react";

export type CombatMusicSnapshot = {
  /** True while active combat or combat hysteresis cooldown is running. */
  readonly active: boolean;
  /** True once combat has erupted at least once in the current round. */
  readonly hadContactInRound: boolean;
};

const IDLE_SNAPSHOT: CombatMusicSnapshot = {
  active: false,
  hadContactInRound: false,
};

let snapshot: CombatMusicSnapshot = IDLE_SNAPSHOT;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function getCombatMusicSnapshot(): CombatMusicSnapshot {
  return snapshot;
}

export function subscribeCombatMusic(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setCombatMusicActive(active: boolean): void {
  const nextHadContact = snapshot.hadContactInRound || active;
  if (
    snapshot.active === active &&
    snapshot.hadContactInRound === nextHadContact
  ) {
    return;
  }
  snapshot = {
    active,
    hadContactInRound: nextHadContact,
  };
  notify();
}

export function resetCombatMusicState(): void {
  if (!snapshot.active && !snapshot.hadContactInRound) return;
  snapshot = IDLE_SNAPSHOT;
  notify();
}

export function useCombatMusicSnapshot(): CombatMusicSnapshot {
  return useSyncExternalStore(
    subscribeCombatMusic,
    getCombatMusicSnapshot,
    getCombatMusicSnapshot,
  );
}
