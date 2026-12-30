// apps/toyota-wars/feature/roads/components/road-network-manager.tsx
"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { Environment } from "@toyota/models";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import type { RoadNetwork } from "@/lib/map/map.network";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import type { LocationId } from "@/lib/map/map.world";

interface Props {
  network: RoadNetwork;
  terrain: TerrainSampler;
  bound?: number;
  focus?: { readonly x: number; readonly z: number };
  visibleRadius?: number;
}

/**
 * Renders road-connected location sites (outposts/pads).
 * Roadbed surfaces and sand-drifted shoulders are blended directly in
 * `TerrainManager`'s shader via the 2048x2048 road splat map for zero
 * hard edges, zero z-fighting, and fewer draw calls.
 */
export const RoadNetworkManager = memo(function RoadNetworkManager({
  network,
}: Props) {
  const sites = useMemo(() => [...network.locations.values()], [network]);

  const previousSiteIds = useRef<Set<LocationId>>(new Set());
  useEffect(() => {
    const nextSiteIds = new Set(sites.map((site) => site.id));
    let sitesAdded = 0;
    let sitesRemoved = 0;
    for (const id of nextSiteIds) {
      if (!previousSiteIds.current.has(id)) sitesAdded += 1;
    }
    for (const id of previousSiteIds.current) {
      if (!nextSiteIds.has(id)) sitesRemoved += 1;
    }
    previousSiteIds.current = nextSiteIds;
    if (sitesAdded > 0) perfMetrics.recordEvent("map.roadSiteAdd", sitesAdded);
    if (sitesRemoved > 0) {
      perfMetrics.recordEvent("map.roadSiteRemove", sitesRemoved);
    }
  }, [sites]);

  return (
    <group>
      <Environment.LocationSites locations={sites} />
    </group>
  );
});
