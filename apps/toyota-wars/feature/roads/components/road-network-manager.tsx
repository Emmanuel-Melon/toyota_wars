// apps/toyota-wars/feature/roads/components/road-network-manager.tsx
"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { Environment } from "@toyota/models";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { RoadNetwork } from "@/lib/map/map.network";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import type { LocationId } from "@/lib/map/map.world";

interface Props {
  focus: { readonly x: number; readonly z: number };
  bound: number;
  network: RoadNetwork;
  terrain: TerrainSampler;
  visibleRadius?: number;
}

export const RoadNetworkManager = memo(function RoadNetworkManager({
  focus,
  bound,
  network,
  terrain,
  visibleRadius,
}: Props) {
  const material = useMemo(() => {
    const t = Environment.getProceduralRoadTextures();
    for (const tex of [t.colorMap, t.roughnessMap]) {
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(1, 1);
    }
    return new THREE.MeshStandardMaterial({
      map: t.colorMap,
      roughnessMap: t.roughnessMap,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }, []);
  useEffect(() => () => material.dispose(), [material]);

  const chunkCache = useRef<Map<string, THREE.BufferGeometry>>(new Map());
  const cachedContext = useRef<{
    network: RoadNetwork;
    terrain: TerrainSampler;
  } | null>(null);

  if (
    !cachedContext.current ||
    cachedContext.current.network !== network ||
    cachedContext.current.terrain !== terrain
  ) {
    for (const geometry of chunkCache.current.values()) {
      geometry.dispose();
    }
    chunkCache.current.clear();
    cachedContext.current = { network, terrain };
  }

  const view = useMemo(() => {
    const radius = visibleRadius ?? Math.hypot(bound, bound);
    return {
      chunks: network.chunksNear(focus.x, focus.z, radius),
      sites: network.locationsNear(focus.x, focus.z, radius),
    };
  }, [bound, focus.x, focus.z, network, visibleRadius]);

  const chunkSignature = useMemo(
    () => view.chunks.map((chunk) => chunk.key).join(","),
    [view.chunks],
  );
  const chunksBySignature = useRef(view.chunks);
  chunksBySignature.current = view.chunks;

  useEffect(() => {
    const activeKeys = new Set(
      chunksBySignature.current.map((chunk) => chunk.key),
    );
    for (const [key, geometry] of chunkCache.current) {
      if (activeKeys.has(key)) continue;
      geometry.dispose();
      chunkCache.current.delete(key);
    }
  }, [chunkSignature]);

  const roadGeometry = useMemo(() => {
    const chunks = chunksBySignature.current;
    if (chunks.length === 0) return null;
    const geometries = chunks.map((chunk) => {
      let geometry = chunkCache.current.get(chunk.key);
      if (!geometry) {
        geometry = Environment.buildRoadChunkGeometry(chunk, terrain);
        chunkCache.current.set(chunk.key, geometry);
      }
      return geometry;
    });
    const merged =
      geometries.length === 1
        ? geometries[0].clone()
        : mergeGeometries(geometries, false);
    if (merged && geometries.length > 1) {
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
    }
    return merged;
  }, [chunkSignature, terrain]);

  useEffect(
    () => () => {
      roadGeometry?.dispose();
    },
    [roadGeometry],
  );

  useEffect(
    () => () => {
      for (const geometry of chunkCache.current.values()) {
        geometry.dispose();
      }
      chunkCache.current.clear();
    },
    [],
  );

  const previousChunkKeys = useRef<Set<string>>(new Set());
  const previousSiteIds = useRef<Set<LocationId>>(new Set());
  useEffect(() => {
    const nextChunkKeys = new Set(view.chunks.map((chunk) => chunk.key));
    const nextSiteIds = new Set(view.sites.map((site) => site.id));
    let chunksAdded = 0;
    let chunksRemoved = 0;
    let sitesAdded = 0;
    let sitesRemoved = 0;
    for (const key of nextChunkKeys) {
      if (!previousChunkKeys.current.has(key)) chunksAdded += 1;
    }
    for (const key of previousChunkKeys.current) {
      if (!nextChunkKeys.has(key)) chunksRemoved += 1;
    }
    for (const id of nextSiteIds) {
      if (!previousSiteIds.current.has(id)) sitesAdded += 1;
    }
    for (const id of previousSiteIds.current) {
      if (!nextSiteIds.has(id)) sitesRemoved += 1;
    }
    previousChunkKeys.current = nextChunkKeys;
    previousSiteIds.current = nextSiteIds;
    if (chunksAdded > 0)
      perfMetrics.recordEvent("map.roadChunkAdd", chunksAdded);
    if (chunksRemoved > 0)
      perfMetrics.recordEvent("map.roadChunkRemove", chunksRemoved);
    if (sitesAdded > 0) perfMetrics.recordEvent("map.roadSiteAdd", sitesAdded);
    if (sitesRemoved > 0)
      perfMetrics.recordEvent("map.roadSiteRemove", sitesRemoved);
  }, [view]);

  return (
    <group>
      {roadGeometry ? (
        <mesh
          geometry={roadGeometry}
          material={material}
          renderOrder={1}
          receiveShadow
          castShadow={false}
        />
      ) : null}
      <Environment.LocationSites locations={view.sites} />
    </group>
  );
});
