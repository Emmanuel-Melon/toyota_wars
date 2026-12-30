// apps/toyota-wars/store/battle/battle-selectors.ts
"use client";

import type { RefObject } from "react";
import { useShallow } from "zustand/react/shallow";
import type { Unit, UnitRegistry } from "@/lib/squad/squad.registry";
import type { ProjectileSystemHandle, WreckRegistry } from "@toyota/combat";
import type { PlayerEngagementDirector } from "@toyota/ai";
import type { DropDirector } from "@/lib/salvage/drop-director";
import { useBattleStore } from "./battle-store-provider";

export function useBattle(): {
  registry: UnitRegistry;
  wrecks: WreckRegistry;
  projectiles: RefObject<ProjectileSystemHandle | null>;
  engagementDirector: PlayerEngagementDirector;
  dropDirector: DropDirector;
} {
  return useBattleStore(
    useShallow((s) => ({
      registry: s.registry,
      wrecks: s.wrecks,
      projectiles: s.projectiles,
      engagementDirector: s.engagementDirector,
      dropDirector: s.dropDirector,
    })),
  );
}

/** Re-renders when units join or leave. Not for per-frame data: read unit.position in useFrame. */
export function useUnits(): readonly Unit[] {
  return useBattleStore((s) => s.units);
}

/** The projectile pool handle. `.current` is null until <ProjectileSystem> mounts. */
export function useProjectileSystem(): RefObject<ProjectileSystemHandle | null> {
  return useBattleStore((s) => s.projectiles);
}

export function useWrecks(): WreckRegistry {
  return useBattleStore((s) => s.wrecks);
}

export function useDropDirector(): DropDirector {
  return useBattleStore((s) => s.dropDirector);
}
