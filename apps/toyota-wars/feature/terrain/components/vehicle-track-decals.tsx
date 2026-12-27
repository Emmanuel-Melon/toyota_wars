// apps/toyota-wars/feature/terrain/components/vehicle-track-decals.tsx
"use client";

import { useCallback, useEffect, useMemo } from "react";
import { COMBAT_CONFIG } from "@toyota/combat";
import { Environment } from "@toyota/models";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useBattle } from "@/store/battle/battle-selectors";
import { PerfScope } from "@/feature/debug/components/perf-scope";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import { useGameFrame } from "@/render-loop";
import {
  fillWheelEmitters,
  type VehicleWheelEmitter,
} from "../hooks/use-wheel-emitters";

const SAMPLE_INTERVAL = 0.1;
const MAX_SEGMENTS_PER_FRAME = 96;
const JITTER_SQ = 0.001;
const TRACK_Y_BIAS = 0.035;

type HistoryEntry = {
  x: number;
  y: number;
  z: number;
  sampleAt: number;
};

function staggerOffsetSeconds(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 16) * (SAMPLE_INTERVAL / 16);
}

export function VehicleTrackDecals() {
  const arena = useArenaRuntime();
  const { registry } = useBattle();

  const decals = useMemo(() => new Environment.VehicleTrackDecalBuffer(), []);
  const history = useMemo(() => new Map<string, HistoryEntry>(), []);
  const seen = useMemo(() => new Set<string>(), []);
  const segments = useMemo<Environment.VehicleTrackSegment[]>(() => [], []);
  const segmentPool = useMemo<Environment.VehicleTrackSegment[]>(() => [], []);
  const emittersScratch = useMemo<VehicleWheelEmitter[]>(() => [], []);
  const emitterPoolScratch = useMemo<
    Array<{
      vehicleId: string;
      wheelId: string;
      x: number;
      z: number;
      speed: number;
      dirX: number;
      dirZ: number;
      strength: number;
    }>
  >(() => [], []);

  useEffect(() => () => decals.dispose(), [decals]);

  const isOffRoad = useCallback(
    (x: number, z: number) =>
      arena.roads.distanceToRoad(x, z) > arena.roadWidth / 2 + 2,
    [arena.roads, arena.roadWidth],
  );

  useGameFrame(() => {
    const now = performance.now() / 1000;
    decals.setTime(now);
    segments.length = 0;
    seen.clear();

    for (const unit of registry.all()) {
      if (
        unit.kind !== "tank" &&
        !(unit.kind === "player" && unit.id === COMBAT_CONFIG.PLAYER_ID)
      ) {
        continue;
      }

      const emitters = fillWheelEmitters(
        unit.body,
        isOffRoad,
        emittersScratch,
        emitterPoolScratch,
        unit.id,
      );
      for (const emitter of emitters) {
        if (emitter.strength < 1) continue;
        pushSegment(
          emitter,
          now,
          history,
          seen,
          segments,
          segmentPool,
          arena.terrain,
        );
      }
    }

    for (const key of history.keys()) {
      if (!seen.has(key)) history.delete(key);
    }

    decals.recordSegments(segments, now);
    if (segments.length > 0) {
      perfMetrics.recordEvent("map.trackSegment", segments.length);
    }
  }, "vfx");

  return (
    <PerfScope id="VehicleTrackDecals">
      <group name="env:trackDecals">
        <primitive object={decals.mesh} />
      </group>
    </PerfScope>
  );
}

function pushSegment(
  emitter: VehicleWheelEmitter,
  now: number,
  history: Map<string, HistoryEntry>,
  seen: Set<string>,
  segments: Environment.VehicleTrackSegment[],
  segmentPool: Environment.VehicleTrackSegment[],
  terrain: Environment.TerrainSampler,
): void {
  const key = `${emitter.vehicleId}:${emitter.wheelId}`;
  seen.add(key);

  const previous = history.get(key);
  if (!previous) {
    history.set(key, {
      x: emitter.x,
      y: terrain.getHeight(emitter.x, emitter.z) + TRACK_Y_BIAS,
      z: emitter.z,
      sampleAt: now - staggerOffsetSeconds(key),
    });
    return;
  }
  if (now - previous.sampleAt < SAMPLE_INTERVAL) return;

  const dx = emitter.x - previous.x;
  const dz = emitter.z - previous.z;
  if (dx * dx + dz * dz < JITTER_SQ) return;

  const y1 = terrain.getHeight(emitter.x, emitter.z) + TRACK_Y_BIAS;

  if (segments.length < MAX_SEGMENTS_PER_FRAME) {
    const slotIndex = segments.length;
    let slot = segmentPool[slotIndex];
    if (!slot) {
      slot = {
        x0: 0,
        y0: 0,
        z0: 0,
        x1: 0,
        y1: 0,
        z1: 0,
        strength: 0,
      };
      segmentPool[slotIndex] = slot;
    }
    slot.x0 = previous.x;
    slot.y0 = previous.y;
    slot.z0 = previous.z;
    slot.x1 = emitter.x;
    slot.y1 = y1;
    slot.z1 = emitter.z;
    slot.strength = emitter.strength;
    segments.push(slot);
  }

  previous.x = emitter.x;
  previous.y = y1;
  previous.z = emitter.z;
  previous.sampleAt = now;
}
