// apps/toyota-wars/feature/effects/projectile-explosion.fx.tsx
"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TIME_OF_DAY } from "@toyota/missions";
import { useQuarksSystemPool } from "@/store/quarks/quarks-selectors";
import { placeSystem } from "../fx-utils";
import {
  createDirtEjecta,
  createExplosionFlash,
  createExplosionSmoke,
  createFireball,
  createSparks,
  setExplosionScale,
  useExplosionMaterials,
} from "../explosion-recipe";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useGameFrame } from "@/render-loop";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useMission } from "@/store/missions/mission-selectors";
import {
  addSmokeCloud,
  clearSmokeClouds,
  tickSmokeClouds,
} from "@toyota/combat";
import { getWeaponFx } from "@/lib/fx/fx.config";
import type { EffectProps } from "../effects.types";

const POOL_SIZE = 20;
const SHOCKWAVE_POOL_SIZE = 8;
const SHOCKWAVE_DURATION = 0.42;
const LIGHT_POOL_SIZE = 4;
const FLASH_LIGHT_DURATION = 0.28;

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const GROUND_POS = new THREE.Vector3();

type ShockwaveState = {
  age: number;
  maxScale: number;
  active: boolean;
};

type BlastLightState = {
  remaining: number;
  peak: number;
};

export function ProjectileExplosionFx({ paused }: EffectProps) {
  const cursor = useRef(0);
  const shockwaveCursor = useRef(0);
  const lightCursor = useRef(0);

  const arena = useArenaRuntime();
  const arenaRef = useRef(arena);
  arenaRef.current = arena;

  const { mission } = useMission();
  const isNightRef = useRef(mission?.timeOfDay === TIME_OF_DAY.NIGHT);
  isNightRef.current = mission?.timeOfDay === TIME_OF_DAY.NIGHT;

  const materials = useExplosionMaterials();

  const createFlashSystem = useCallback(
    () => createExplosionFlash(materials.flash),
    [materials],
  );
  const createFireballSystem = useCallback(
    () => createFireball(materials.fireball),
    [materials],
  );
  const createSmokeSystem = useCallback(
    () => createExplosionSmoke(materials.smoke),
    [materials],
  );
  const createDirtSystem = useCallback(
    () => createDirtEjecta(materials.dirt),
    [materials],
  );
  const createSparkSystem = useCallback(
    () => createSparks(materials.sparks),
    [materials],
  );

  const flashes = useQuarksSystemPool(POOL_SIZE, createFlashSystem, [
    createFlashSystem,
  ]);
  const fireballs = useQuarksSystemPool(POOL_SIZE, createFireballSystem, [
    createFireballSystem,
  ]);
  const smoke = useQuarksSystemPool(POOL_SIZE, createSmokeSystem, [
    createSmokeSystem,
  ]);
  const dirt = useQuarksSystemPool(POOL_SIZE, createDirtSystem, [
    createDirtSystem,
  ]);
  const sparks = useQuarksSystemPool(POOL_SIZE, createSparkSystem, [
    createSparkSystem,
  ]);

  // Pooled ground shockwave rings (shared unit RingGeometry, per-slot material opacity)
  const shockwaveGeometry = useMemo(() => {
    const geo = new THREE.RingGeometry(0.68, 1.0, 28);
    geo.rotateX(-Math.PI / 2);
    return geo;
  }, []);
  const shockwaveMaterials = useMemo(
    () =>
      Array.from(
        { length: SHOCKWAVE_POOL_SIZE },
        () =>
          new THREE.MeshBasicMaterial({
            color: "#e2c89c",
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
      ),
    [],
  );
  const shockwaveRefs = useRef<Array<THREE.Mesh | null>>([]);
  const shockwaveStates = useRef<ShockwaveState[]>(
    Array.from({ length: SHOCKWAVE_POOL_SIZE }, () => ({
      age: 0,
      maxScale: 10,
      active: false,
    })),
  );

  const lightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const lightStates = useRef<BlastLightState[]>(
    Array.from({ length: LIGHT_POOL_SIZE }, () => ({ remaining: 0, peak: 0 })),
  );

  useEffect(
    () => () => {
      shockwaveGeometry.dispose();
      for (let i = 0; i < shockwaveMaterials.length; i += 1) {
        shockwaveMaterials[i].dispose();
      }
    },
    [shockwaveGeometry, shockwaveMaterials],
  );

  useFxEvent("explosion", (event) => {
    const spec = getWeaponFx(event.weapon).explosion;
    if (!spec) return;

    const index = cursor.current++ % POOL_SIZE;
    const flashSystem = flashes[index];
    const fireballSystem = fireballs[index];
    const smokeSystem = smoke[index];
    const dirtSystem = dirt[index];
    const sparkSystem = sparks[index];
    const layers = {
      flash: flashSystem,
      fireball: fireballSystem,
      smoke: smokeSystem,
      dirt: dirtSystem,
      sparks: sparkSystem,
    };

    setExplosionScale(layers, spec.scale);
    fireballSystem.duration = spec.fireDuration;
    sparkSystem.duration = 1.6;
    if (spec.smoke) smokeSystem.duration = spec.smoke.lifetime;
    materials.fireball.color.set(spec.color);
    materials.sparks.color.set(spec.color);

    const groundY = arenaRef.current.terrain.getHeight(
      event.position.x,
      event.position.z,
    );
    GROUND_POS.set(
      event.position.x,
      Math.max(event.position.y, groundY + 0.12),
      event.position.z,
    );

    placeSystem(flashSystem, GROUND_POS);
    flashSystem.restart();
    placeSystem(fireballSystem, GROUND_POS);
    fireballSystem.restart();
    placeSystem(sparkSystem, GROUND_POS);
    sparkSystem.restart();
    placeSystem(dirtSystem, GROUND_POS, WORLD_UP);
    dirtSystem.restart();

    if (spec.smoke) {
      placeSystem(smokeSystem, GROUND_POS);
      smokeSystem.restart();

      const cloudPosition = GROUND_POS.clone();
      cloudPosition.y += 0.8;
      addSmokeCloud({
        position: cloudPosition,
        radius: spec.smoke.radius,
        height: spec.smoke.height,
        remaining: spec.smoke.lifetime,
        team: event.team,
      });
    }

    // Expanding ground pressure/dust ring
    const ringIndex = shockwaveCursor.current++ % SHOCKWAVE_POOL_SIZE;
    const ringMesh = shockwaveRefs.current[ringIndex];
    const ringState = shockwaveStates.current[ringIndex];
    if (ringMesh && ringState) {
      ringMesh.position.set(event.position.x, groundY + 0.16, event.position.z);
      ringMesh.scale.setScalar(1.2);
      ringMesh.visible = true;
      ringState.age = 0;
      ringState.maxScale = Math.max(8, spec.scale * 7.2);
      ringState.active = true;
      shockwaveMaterials[ringIndex].opacity = 0.65;
    }

    // Dynamic blast flash illumination
    const lightIndex = lightCursor.current++ % LIGHT_POOL_SIZE;
    const light = lightRefs.current[lightIndex];
    const lightState = lightStates.current[lightIndex];
    if (light && lightState) {
      light.position.set(
        GROUND_POS.x,
        GROUND_POS.y + 1.8 * spec.scale,
        GROUND_POS.z,
      );
      const baseIntensity = isNightRef.current ? 85 : 42;
      lightState.peak = baseIntensity * Math.min(2.5, spec.scale);
      lightState.remaining = FLASH_LIGHT_DURATION;
      light.intensity = lightState.peak;
    }
  });

  useFxEvent("clear", () => {
    clearSmokeClouds();
    for (const system of flashes) system.stop();
    for (const system of fireballs) system.stop();
    for (const system of smoke) system.stop();
    for (const system of dirt) system.stop();
    for (const system of sparks) system.stop();
    for (let i = 0; i < SHOCKWAVE_POOL_SIZE; i += 1) {
      shockwaveStates.current[i].active = false;
      shockwaveMaterials[i].opacity = 0;
      const mesh = shockwaveRefs.current[i];
      if (mesh) mesh.visible = false;
    }
    for (let i = 0; i < LIGHT_POOL_SIZE; i += 1) {
      lightStates.current[i].remaining = 0;
      const light = lightRefs.current[i];
      if (light) light.intensity = 0;
    }
  });

  useGameFrame((_, delta) => {
    if (!paused) tickSmokeClouds(delta);
  }, "projectiles");

  useGameFrame((_, delta) => {
    if (paused) return;

    for (let i = 0; i < SHOCKWAVE_POOL_SIZE; i += 1) {
      const state = shockwaveStates.current[i];
      if (!state.active) continue;
      state.age += delta;
      const t = state.age / SHOCKWAVE_DURATION;
      const mesh = shockwaveRefs.current[i];
      if (t >= 1 || !mesh) {
        state.active = false;
        shockwaveMaterials[i].opacity = 0;
        if (mesh) mesh.visible = false;
        continue;
      }
      // Fast initial blast wave expansion with smooth deceleration
      const eased = 1 - Math.pow(1 - t, 2.4);
      mesh.scale.setScalar(1.2 + eased * state.maxScale);
      shockwaveMaterials[i].opacity = 0.65 * Math.pow(1 - t, 1.8);
    }

    for (let i = 0; i < LIGHT_POOL_SIZE; i += 1) {
      const state = lightStates.current[i];
      if (state.remaining <= 0) continue;
      state.remaining = Math.max(0, state.remaining - delta);
      const light = lightRefs.current[i];
      if (light) {
        const ratio = state.remaining / FLASH_LIGHT_DURATION;
        light.intensity = state.peak * ratio * ratio;
      }
    }
  }, "vfx");

  return (
    <>
      {shockwaveMaterials.map((material, index) => (
        <mesh
          key={`shockwave-${index}`}
          ref={(mesh) => {
            shockwaveRefs.current[index] = mesh;
          }}
          geometry={shockwaveGeometry}
          material={material}
          visible={false}
          frustumCulled={false}
          renderOrder={1}
        />
      ))}
      {Array.from({ length: LIGHT_POOL_SIZE }, (_, index) => (
        <pointLight
          key={`blast-light-${index}`}
          ref={(light) => {
            lightRefs.current[index] = light;
          }}
          color="#ff9933"
          distance={42}
          intensity={0}
          decay={1.8}
        />
      ))}
    </>
  );
}
