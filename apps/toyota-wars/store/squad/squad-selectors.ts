// apps/toyota-wars/store/squad-selectors.ts
"use client";

import { useShallow } from "zustand/react/shallow";
import type { SquadState } from "./squad-store";
import { useSquadStore } from "./squad-store-provider";

/** Drop-in replacement for the full squad context value. */
export function useSquadContext(): SquadState {
  return useSquadStore(
    useShallow((s) => {
      const { syncSquadState, ...state } = s;
      void syncSquadState;
      return state;
    }),
  );
}

/** Reactive AI behavior flags — re-renders only when team rules or combat posture change. */
export function useSquadTactics() {
  return useSquadStore(
    useShallow((s) => ({
      team: s.team,
      retreatOnDamage: s.retreatOnDamage,
      attackMode: s.attackMode,
    })),
  );
}

/** Static/arena obstacle list for pathfinding and avoidance. */
export function useSquadObstacles() {
  return useSquadStore((s) => s.obstacles);
}

/** Per-frame refs for AI steering/targeting loops — never re-renders on flag toggles. */
export function useSquadRefs() {
  return useSquadStore(
    useShallow((s) => ({
      targetPositionsRef: s.targetPositionsRef,
      targetIdsRef: s.targetIdsRef,
      contactsRef: s.contactsRef,
      squadOrdersRef: s.squadOrdersRef,
    })),
  );
}
