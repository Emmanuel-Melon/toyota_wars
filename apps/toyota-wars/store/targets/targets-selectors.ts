"use client";

import { useTargetsStore } from "./targets-store-provider";

export function useEnemies() {
  return useTargetsStore((state) => state.enemies);
}

export function useAllyTargets() {
  return useTargetsStore((state) => state.allyTargets);
}

export function usePlayerTargetRef() {
  return useTargetsStore((state) => state.playerTarget);
}

export function useProjectileTargets() {
  return useTargetsStore((state) => state.projectileTargets);
}
