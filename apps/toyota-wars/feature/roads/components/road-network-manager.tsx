// apps/toyota-wars/feature/roads/components/road-network-manager.tsx
"use client";

import { memo, useEffect, useMemo, useRef } from "react";
import { Environment } from "@toyota/models";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { RoadChunkRef, RoadNetwork } from "@/lib/map/map.network";
import type { TerrainSampler } from "@/lib/map/map.terrain";
import type { LocationId } from "@/lib/map/map.world";

const ROAD_CELL_SIZE = 240;

interface Props {
  network: RoadNetwork;
  terrain: TerrainSampler;
  bound?: number;
  focus?: { readonly x: number; readonly z: number };
  visibleRadius?: number;
}

type RoadCellMesh = {
  key: string;
  geometry: THREE.BufferGeometry;
};

export const RoadNetworkManager = memo(function RoadNetworkManager({
  network,
  terrain,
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

  const sites = useMemo(
    () => [...network.locations.values()],
    [network],
  );

  // Build all road cells once per arena load, partitioned into 240 m spatial cells
  // with tight bounding spheres so out-of-view segments are frustum-culled.
  const roadCells = useMemo<RoadCellMesh[]>(() => {
    if (network.chunks.length === 0) return [];

    const byCell = new Map<string, RoadChunkRef[]>();
    for (const chunk of network.chunks) {
      const cell = Environment.worldToChunk(
        chunk.cx,
        chunk.cz,
        ROAD_CELL_SIZE,
      );
      const cellKey = `${cell.x}:${cell.z}`;
      let list = byCell.get(cellKey);
      if (!list) {
        list = [];
        byCell.set(cellKey, list);
      }
      list.push(chunk);
    }

    const cells: RoadCellMesh[] = [];
    for (const [cellKey, chunks] of byCell) {
      if (chunks.length === 1) {
        const geometry = Environment.buildRoadChunkGeometry(chunks[0], terrain);
        cells.push({ key: cellKey, geometry });
        continue;
      }

      const geometries = chunks.map((chunk) =>
        Environment.buildRoadChunkGeometry(chunk, terrain),
      );
      const merged = mergeGeometries(geometries, false);
      for (const geometry of geometries) geometry.dispose();
      if (!merged) continue;
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      cells.push({ key: cellKey, geometry: merged });
    }

    return cells;
  }, [network, terrain]);

  useEffect(
    () => () => {
      for (const cell of roadCells) cell.geometry.dispose();
    },
    [roadCells],
  );

  const previousChunkKeys = useRef<Set<string>>(new Set());
  const previousSiteIds = useRef<Set<LocationId>>(new Set());
  useEffect(() => {
    const nextChunkKeys = new Set(network.chunks.map((chunk) => chunk.key));
    const nextSiteIds = new Set(sites.map((site) => site.id));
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
  }, [network, sites]);

  return (
    <group>
      {roadCells.map((cell) => (
        <mesh
          key={cell.key}
          geometry={cell.geometry}
          material={material}
          renderOrder={1}
          receiveShadow
          castShadow={false}
          frustumCulled
        />
      ))}
      <Environment.LocationSites locations={sites} />
    </group>
  );
});
