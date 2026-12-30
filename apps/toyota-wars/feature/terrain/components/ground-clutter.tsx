// apps/toyota-wars/feature/terrain/components/ground-clutter.tsx
"use client";

import { useRef } from "react";
import { Environment } from "@toyota/models";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import type { ArenaObstacle } from "@/lib/map/arena";
import type { RoadNetwork } from "@/lib/map/map.network";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import { useSnappedScatter } from "../hooks/use-snapped-scatter";

type WorldPosition = { readonly x: number; readonly z: number };

interface GroundClutterProps {
  playerBody: { readonly position: WorldPosition };
  terrain: TerrainSampler;
  obstacles?: readonly ArenaObstacle[];
  roads?: Pick<RoadNetwork, "distanceToRoad">;
  roadWidth?: number;
  bound?: number;
  areaSize?: number;
  count?: number;
  seed?: number;
}

export function GroundClutter({
  playerBody,
  terrain,
  obstacles = [],
  roads,
  roadWidth = 0,
  bound,
  areaSize = 180,
  count = 640,
  seed = 41,
}: GroundClutterProps) {
  const snapStep = Math.max(20, areaSize * 0.25);
  const fieldRef = useRef<Environment.GroundClutterFieldHandle>(null);
  const initialCenter = useSnappedScatter(playerBody, snapStep, (x, z) => {
    perfMetrics.recordEvent("map.clutterScatter");
    fieldRef.current?.scatter(x, z);
  });

  return (
    <Environment.GroundClutterField
      ref={fieldRef}
      initialCenterX={initialCenter.x}
      initialCenterZ={initialCenter.z}
      terrain={terrain}
      obstacles={obstacles}
      roads={roads}
      roadWidth={roadWidth}
      bound={bound}
      areaSize={areaSize}
      count={count}
      seed={seed}
    />
  );
}
