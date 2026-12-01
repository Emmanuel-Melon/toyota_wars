// apps/toyota-wars/store/quarks-selectors.ts
"use client";

import { useEffect, useMemo, type DependencyList } from "react";
import type { BatchedRenderer, ParticleSystem } from "three.quarks";
import { useQuarksStore } from "./quarks-store-provider";

export function useQuarksBatch(): BatchedRenderer {
  return useQuarksStore((s) => s.batchRenderer);
}

export function useQuarksPaused(): boolean {
  return useQuarksStore((s) => s.paused);
}

export function useQuarksSystem(
  factory: () => ParticleSystem | null,
  deps: DependencyList = [],
) {
  const renderer = useQuarksBatch();
  const system = useMemo(() => {
    const created = factory();
    created?.stop();
    return created;
  }, [renderer, ...deps]);

  useEffect(() => {
    if (!system || !renderer) return;
    renderer.addSystem(system);
    if (!system.emitter.parent) renderer.add(system.emitter);
    return () => {
      system.dispose();
      renderer.deleteSystem(system);
    };
  }, [renderer, system]);

  return system;
}

export function useQuarksSystemPool(
  size: number,
  factory: (index: number) => ParticleSystem,
  deps: DependencyList = [],
) {
  const renderer = useQuarksBatch();
  const systems = useMemo(
    () =>
      Array.from({ length: size }, (_, index) => {
        const created = factory(index);
        created.stop();
        return created;
      }),
    [renderer, size, ...deps],
  );

  useEffect(() => {
    if (!renderer) return;
    for (const system of systems) {
      renderer.addSystem(system);
      if (!system.emitter.parent) renderer.add(system.emitter);
    }
    return () => {
      for (const system of systems) {
        system.dispose();
        renderer.deleteSystem(system);
      }
    };
  }, [renderer, systems]);

  return systems;
}
