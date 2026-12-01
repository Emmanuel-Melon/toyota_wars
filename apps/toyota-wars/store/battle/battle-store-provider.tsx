// apps/toyota-wars/store/battle/battle-store-provider.tsx
"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import type { UnitDef } from "@/lib/squad/squad.registry";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import { createBattleStore, type BattleStoreState } from "./battle-store";

const BattleStoreContext = createContext<StoreApi<BattleStoreState> | null>(
  null,
);

/** Must be rendered INSIDE <Canvas>: r3f is a separate React root, so outside context doesn't cross. */
export function BattleStoreProvider({ children }: { children: ReactNode }) {
  const [store] = useState(createBattleStore);

  useEffect(() => {
    const state = store.getState();
    const unsubscribe = state.registry.subscribe(() => {
      state.syncUnitsSnapshot();
    });
    state.syncUnitsSnapshot();

    return () => {
      unsubscribe();
    };
  }, [store]);

  // Dev only: window.__battle.registry.debugSnapshot()
  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    const { registry, wrecks, projectiles } = store.getState();
    const w = window as unknown as {
      __battle?: Pick<BattleStoreState, "registry" | "wrecks" | "projectiles">;
    };
    w.__battle = { registry, wrecks, projectiles };
    return () => {
      delete w.__battle;
    };
  }, [store]);

  return (
    <BattleStoreContext.Provider value={store}>
      {children}
    </BattleStoreContext.Provider>
  );
}

function useBattleStoreContext(): StoreApi<BattleStoreState> {
  const store = useContext(BattleStoreContext);
  if (!store) {
    throw new Error("useBattleStore must be used inside <BattleStoreProvider>");
  }
  return store;
}

export function useBattleStore<T>(selector: (state: BattleStoreState) => T): T {
  return useStore(useBattleStoreContext(), selector);
}

export function useBattleStoreApi(): StoreApi<BattleStoreState> {
  return useBattleStoreContext();
}

/** Registers a unit for as long as the calling component is mounted. */
export function useRegisterUnit(def: UnitDef, enabled = true) {
  const registerUnit = useBattleStore((s) => s.registerUnit);
  const { id, team, kind, radius, ai, loadout, body, nudge } = def;
  // Compare loadout by value: callers may pass a fresh object every render.
  const loadoutModel = loadout?.model;
  const loadoutPlatform = loadout?.platform;
  const loadoutWeapon = loadout?.weapon;

  useEffect(() => {
    if (!enabled) return;
    return registerUnit({
      id,
      team,
      kind,
      radius,
      ai,
      loadout:
        loadoutModel !== undefined &&
        loadoutPlatform !== undefined &&
        loadoutWeapon !== undefined
          ? {
              model: loadoutModel,
              platform: loadoutPlatform,
              weapon: loadoutWeapon,
            }
          : undefined,
      body,
      nudge,
    });
  }, [
    registerUnit,
    id,
    team,
    kind,
    radius,
    ai,
    loadoutModel,
    loadoutPlatform,
    loadoutWeapon,
    body,
    nudge,
    enabled,
  ]);
}

/** Clears scene-owned battle artifacts when the roster is reset. */
export function BattleResetEffects() {
  const resetEpoch = useCombatStore((state) => state.resetEpoch);
  const resetSceneArtifacts = useBattleStore((s) => s.resetSceneArtifacts);
  const previousEpoch = useRef(resetEpoch);

  useEffect(() => {
    if (previousEpoch.current === resetEpoch) return;
    previousEpoch.current = resetEpoch;
    resetSceneArtifacts();
  }, [resetEpoch, resetSceneArtifacts]);

  return null;
}
