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
import { PlayerEngagementDirector } from "@toyota/ai";
import { DropDirector } from "@/lib/salvage/drop-director";

export interface BattleStoreState {
  registry: UnitRegistry;
  wrecks: WreckRegistry;
  /** Scene-level projectile pool handle. `.current` is null until <ProjectileSystem> mounts. */
  projectiles: RefObject<ProjectileSystemHandle | null>;
  /** Global attack-token director capping how many enemies focus the player across all squads. */
  engagementDirector: PlayerEngagementDirector;
  /** Dynamic salvage drop director with fixed 4-slot pickup pool. */
  dropDirector: DropDirector;
  units: readonly Unit[];
  syncUnitsSnapshot: () => void;
  registerUnit: (def: UnitDef) => () => void;
  resetSceneArtifacts: () => void;
}

export function createBattleStore() {
  const registry = new UnitRegistry();
  const wrecks = new WreckRegistry();
  const engagementDirector = new PlayerEngagementDirector();
  const dropDirector = new DropDirector();
  const projectiles: RefObject<ProjectileSystemHandle | null> = {
    current: null,
  };

  return createStore<BattleStoreState>()((set, get) => ({
    registry,
    wrecks,
    projectiles,
    engagementDirector,
    dropDirector,
    units: registry.getSnapshot(),

    syncUnitsSnapshot: () => {
      set({ units: get().registry.getSnapshot() });
    },

    registerUnit: (def) => get().registry.register(def),

    resetSceneArtifacts: () => {
      const {
        wrecks: w,
        projectiles: p,
        engagementDirector: director,
        dropDirector: drops,
      } = get();
      w.clear();
      p.current?.clear();
      director.clear();
      drops.clear();
      clearMissionUnitPositions();
      clearDamageWarnings();
    },
  }));
}
