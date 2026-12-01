// apps/toyota-wars/store/battle/battle-store.ts
import type { RefObject } from "react";
import { createStore } from "zustand/vanilla";
import {
  UnitRegistry,
  type Unit,
  type UnitDef,
} from "@/lib/squad/squad.registry";
import {
  WreckRegistry,
  clearDamageWarnings,
  type ProjectileSystemHandle,
} from "@toyota/combat";
import { clearMissionUnitPositions } from "@toyota/missions";

export interface BattleStoreState {
  registry: UnitRegistry;
  wrecks: WreckRegistry;
  /** Scene-level projectile pool handle. `.current` is null until <ProjectileSystem> mounts. */
  projectiles: RefObject<ProjectileSystemHandle | null>;
  units: readonly Unit[];
  syncUnitsSnapshot: () => void;
  registerUnit: (def: UnitDef) => () => void;
  resetSceneArtifacts: () => void;
}

export function createBattleStore() {
  const registry = new UnitRegistry();
  const wrecks = new WreckRegistry();
  const projectiles: RefObject<ProjectileSystemHandle | null> = {
    current: null,
  };

  return createStore<BattleStoreState>()((set, get) => ({
    registry,
    wrecks,
    projectiles,
    units: registry.getSnapshot(),

    syncUnitsSnapshot: () => {
      set({ units: get().registry.getSnapshot() });
    },

    registerUnit: (def) => get().registry.register(def),

    resetSceneArtifacts: () => {
      const { wrecks: w, projectiles: p } = get();
      w.clear();
      p.current?.clear();
      clearMissionUnitPositions();
      clearDamageWarnings();
    },
  }));
}
