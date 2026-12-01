"use client";

import { useShallow } from "zustand/react/shallow";
import { useArenaStore } from "../arena-store-provider";

export function useArenaRuntime() {
  return useArenaStore((state) => state.arena);
}

export function useArenaTerrain() {
  return useArenaStore((state) => state.arena.terrain);
}

export function useArenaBound() {
  return useArenaStore((state) => state.arena.bound);
}

export function useArenaSpawn() {
  return useArenaStore(
    useShallow((state) => ({
      playerSpawn: state.arena.playerSpawn,
      playerHeading: state.arena.playerHeading,
    })),
  );
}

export function useArenaCollision() {
  return useArenaStore(
    useShallow((state) => ({
      terrain: state.arena.terrain,
      obstacles: state.arena.obstacles,
      bound: state.arena.bound,
    })),
  );
}

export function useArenaMapData() {
  return useArenaStore(
    useShallow((state) => ({
      terrain: state.arena.terrain,
      roads: state.arena.roads,
      roadWidth: state.arena.roadWidth,
      chunks: state.arena.chunks,
      obstacles: state.arena.obstacles,
      structures: state.arena.structures,
      bound: state.arena.bound,
    })),
  );
}

export function useArenaActions() {
  return useArenaStore(
    useShallow((state) => ({
      setArenaSource: state.setArenaSource,
      resetArena: state.resetArena,
    })),
  );
}
