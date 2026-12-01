// apps/toyota-wars/store/store-selectors.ts
"use client";

import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import type { StoreApi } from "zustand/vanilla";

import type { RunnerStoreInternals } from "./store.types";

export function useStoreShallow<TState, TSelected>(
  storeApi: StoreApi<TState>,
  selector: (state: TState) => TSelected,
): TSelected {
  return useStore(storeApi, useShallow(selector));
}

export function usePickStoreKeys<
  TState extends object,
  TKey extends keyof TState,
>(
  storeApi: StoreApi<TState>,
  keys: readonly TKey[],
): Pick<TState, TKey> {
  return useStore(
    storeApi,
    useShallow((state) => {
      const picked = {} as Pick<TState, TKey>;
      for (const key of keys) {
        picked[key] = state[key];
      }
      return picked;
    }),
  );
}

/**
 * Selects all state fields except internal runner store bindings
 * (`runner`, `syncSnapshot`, `updateRunner`) with shallow equality.
 */
export function usePublicStoreState<TState extends RunnerStoreInternals>(
  storeApi: StoreApi<TState>,
): Omit<TState, keyof RunnerStoreInternals> {
  return useStore(
    storeApi,
    useShallow((state) => {
      const {
        runner: _runner,
        syncSnapshot: _syncSnapshot,
        updateRunner: _updateRunner,
        ...publicState
      } = state;
      return publicState;
    }),
  );
}