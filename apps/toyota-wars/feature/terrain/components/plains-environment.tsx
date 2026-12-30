// apps/toyota-wars/feature/terrain/components/plains-environment.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Environment } from "@toyota/models";
import { DirectionalLight, Object3D } from "three";
import { TIME_OF_DAY } from "@toyota/missions";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useCameraModeValue } from "@/store/camera-mode/camera-mode-selectors";
import { useMission } from "@/store/missions/mission-selectors";
import { usePlayerBody } from "@/store/player/player-selectors";
import { PerfScope } from "@/feature/debug/components/perf-scope";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import { isRoamMode } from "@/feature/drone/drone.types";
import { useGameFrame } from "@/render-loop";
import { TerrainManager } from "./terrain-manager";
import { useWheelEmitters } from "../hooks/use-wheel-emitters";
import { RoadNetworkManager } from "../../roads/components/road-network-manager";
import { ENVIRONMENT_PRESETS } from "./plains-environment.config";
import { GrassPatches } from "./grass-patches";
import { GroundClutter } from "./ground-clutter";
import { TreePatches } from "./tree-patches";
import { SkyDome } from "./sky-dome";
import { HorizonSilhouettes } from "./horizon-silhouettes";
import { useDroneRoam } from "@/feature/drone/components/drone-roam.context";

type WorldPoint = { readonly x: number; readonly z: number };
type FocusSource = { readonly position: WorldPoint };

const SHADOW_MAP_SIZE = 1024;
const SHADOW_RADIUS = 56;
const SHADOW_LIGHT_DISTANCE = 125;
const SHADOW_TEXEL = (SHADOW_RADIUS * 2) / SHADOW_MAP_SIZE;

function snapShadow(value: number): number {
  return Math.round(value / SHADOW_TEXEL) * SHADOW_TEXEL;
}

function snapFocus(focus: FocusSource, step: number): WorldPoint {
  return {
    x: Math.round(focus.position.x / step) * step,
    z: Math.round(focus.position.z / step) * step,
  };
}

function samePoint(a: WorldPoint, b: WorldPoint): boolean {
  return a.x === b.x && a.z === b.z;
}

export function PlainsEnvironment() {
  const playerBody = usePlayerBody();
  const mode = useCameraModeValue();
  const { streamingFocus } = useDroneRoam();
  const arena = useArenaRuntime();
  const { mission } = useMission();
  const preset = ENVIRONMENT_PRESETS[mission?.timeOfDay ?? TIME_OF_DAY.DAY];
  const focus = isRoamMode(mode) ? streamingFocus : playerBody;
  const snapStep = Math.max(40, arena.chunks.size);
  const [focusPoint, setFocusPoint] = useState(() =>
    snapFocus(focus, snapStep),
  );
  const focusPointRef = useRef(focusPoint);
  const lightRef = useRef<DirectionalLight | null>(null);
  const lightTarget = useMemo(() => new Object3D(), []);
  const lastShadowX = useRef(Number.NaN);
  const lastShadowZ = useRef(Number.NaN);
  const lastLightOffset = useRef<readonly [number, number, number] | null>(
    null,
  );
  const lightOffset = useMemo<[number, number, number]>(() => {
    const [lx, ly, lz] = preset.lightPosition;
    const len = Math.hypot(lx, ly, lz) || 1;
    const scale = SHADOW_LIGHT_DISTANCE / len;
    return [lx * scale, ly * scale, lz * scale];
  }, [preset.lightPosition]);

  const solidObstacles = useMemo(
    () => arena.obstacles.filter((obstacle) => !obstacle.foliage),
    [arena.obstacles],
  );

  const isOffRoad = useCallback(
    (x: number, z: number) =>
      arena.roads.distanceToRoad(x, z) > arena.roadWidth / 2 + 2,
    [arena.roads, arena.roadWidth],
  );

  const getEmitters = useWheelEmitters(playerBody, isOffRoad);

  useEffect(() => {
    const next = snapFocus(focus, snapStep);
    if (samePoint(focusPointRef.current, next)) return;
    focusPointRef.current = next;
    perfMetrics.recordEvent("map.focusSnap");
    setFocusPoint(next);
  }, [focus, snapStep]);

  useGameFrame(() => {
    const next = snapFocus(focus, snapStep);
    if (!samePoint(focusPointRef.current, next)) {
      focusPointRef.current = next;
      perfMetrics.recordEvent("map.focusSnap");
      setFocusPoint(next);
    }

    const light = lightRef.current;
    if (!light) return;
    const x = snapShadow(focus.position.x);
    const z = snapShadow(focus.position.z);
    const previousOffset = lastLightOffset.current;
    const offsetChanged =
      !previousOffset ||
      previousOffset[0] !== lightOffset[0] ||
      previousOffset[1] !== lightOffset[1] ||
      previousOffset[2] !== lightOffset[2];
    if (
      !offsetChanged &&
      x === lastShadowX.current &&
      z === lastShadowZ.current
    ) {
      return;
    }

    lastShadowX.current = x;
    lastShadowZ.current = z;
    lastLightOffset.current = lightOffset;
    lightTarget.position.set(x, 0, z);
    lightTarget.updateMatrixWorld();
    light.position.set(x + lightOffset[0], lightOffset[1], z + lightOffset[2]);
  }, "presentation");

  return (
    <PerfScope id="PlainsEnvironment">
      <color attach="background" args={[preset.background]} />
      <fogExp2 attach="fog" args={[preset.fogColor, preset.fogDensity]} />
      <SkyDome
        zenithColor={preset.zenithColor}
        midSkyColor={preset.midSkyColor}
        horizonSunColor={preset.horizonSunColor}
        horizonAwayColor={preset.horizonAwayColor}
        groundColor={preset.hemiGroundColor}
        sunGlowColor={preset.sunGlowColor}
        sunGlowIntensity={preset.sunGlowIntensity}
        sunDirection={preset.sunPosition}
      />
      <HorizonSilhouettes
        bound={arena.bound}
        seed={arena.seed}
        color={preset.mesaColor}
      />
      <hemisphereLight
        args={[
          preset.hemiSkyColor,
          preset.hemiGroundColor,
          preset.hemiIntensity,
        ]}
      />
      <primitive object={lightTarget} />
      <directionalLight
        ref={lightRef}
        castShadow
        position={lightOffset}
        intensity={preset.lightIntensity}
        color={preset.lightColor}
        target={lightTarget}
        shadow-mapSize-width={SHADOW_MAP_SIZE}
        shadow-mapSize-height={SHADOW_MAP_SIZE}
        shadow-camera-near={1}
        shadow-camera-far={260}
        shadow-camera-left={-SHADOW_RADIUS}
        shadow-camera-right={SHADOW_RADIUS}
        shadow-camera-top={SHADOW_RADIUS}
        shadow-camera-bottom={-SHADOW_RADIUS}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />

      <PerfScope id="TerrainManager">
        <group name="env:terrain">
          <TerrainManager
            focus={focusPoint}
            bound={arena.bound}
            terrain={arena.terrain}
            network={arena.roads}
            chunkSize={arena.chunks.size}
            segments={arena.chunks.segments}
            renderRadius={arena.chunks.renderRadius}
          />
        </group>
      </PerfScope>

      <group name="env:wheelDust">
        <Environment.WheelDust
          getEmitters={getEmitters}
          terrain={arena.terrain}
          sunDirection={preset.sunPosition}
          shadowColor={
            mission?.timeOfDay === TIME_OF_DAY.NIGHT ? "#252933" : "#7a5b40"
          }
          sunlitColor={
            mission?.timeOfDay === TIME_OF_DAY.NIGHT ? "#4c5870" : "#e8b57c"
          }
        />
      </group>

      <PerfScope id="RoadNetworkManager">
        <group name="env:roads">
          <RoadNetworkManager network={arena.roads} terrain={arena.terrain} />
        </group>
      </PerfScope>

      <group name="env:obstacles">
        <Environment.ArenaObstacles
          obstacles={solidObstacles}
          terrain={arena.terrain}
        />
      </group>
      <group name="env:structures">
        <Environment.ArenaStructures structures={arena.structures} />
      </group>

      <PerfScope id="GrassPatches">
        <group name="env:grass">
          <GrassPatches
            playerBody={focus}
            terrain={arena.terrain}
            obstacles={arena.obstacles}
            roads={arena.roads}
            roadWidth={arena.roadWidth}
            bound={arena.bound}
          />
        </group>
      </PerfScope>
      <PerfScope id="GroundClutter">
        <group name="env:clutter">
          <GroundClutter
            playerBody={focus}
            terrain={arena.terrain}
            obstacles={solidObstacles}
            roads={arena.roads}
            roadWidth={arena.roadWidth}
            bound={arena.bound}
          />
        </group>
      </PerfScope>
      <PerfScope id="TreePatches">
        <group name="env:trees">
          <TreePatches
            playerBody={focus}
            terrain={arena.terrain}
            obstacles={solidObstacles}
            roads={arena.roads}
            roadWidth={arena.roadWidth}
            bound={arena.bound}
          />
        </group>
      </PerfScope>
    </PerfScope>
  );
}
