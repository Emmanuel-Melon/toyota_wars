// apps/toyota-wars/feature/effects/components/muzzle-flash.fx.tsx
"use client";

import { useCallback, useRef } from "react";
import type * as THREE from "three";
import { TIME_OF_DAY } from "@toyota/missions";
import {
  ConeEmitter,
  ConstantColor,
  ConstantValue,
  IntervalValue,
  ParticleSystem,
  Vector4,
} from "three.quarks";
import { useQuarksSystemPool } from "@/store/quarks/quarks-selectors";
import { useGameFrame } from "@/render-loop";
import { fadeOverLife, placeSystem, setStartColor } from "../fx-utils";
import { useAdditiveFxMaterial } from "../fx-materials";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useMission } from "@/store/missions/mission-selectors";
import { getWeaponFx } from "@/lib/fx/fx.config";

const POOL_SIZE = 24;
const LIGHT_POOL_SIZE = 3;
const FLASH_LIGHT_DURATION = 0.055;

type FlashLightState = {
  remaining: number;
  peak: number;
};

export function MuzzleFlashFx() {
  const cursor = useRef(0);
  const lightCursor = useRef(0);
  const lightRefs = useRef<Array<THREE.PointLight | null>>([]);
  const lightStates = useRef<FlashLightState[]>(
    Array.from({ length: LIGHT_POOL_SIZE }, () => ({ remaining: 0, peak: 0 })),
  );
  const { mission } = useMission();
  const isNightRef = useRef(mission?.timeOfDay === TIME_OF_DAY.NIGHT);
  isNightRef.current = mission?.timeOfDay === TIME_OF_DAY.NIGHT;

  const material = useAdditiveFxMaterial();

  const createSystem = useCallback(
    () =>
      new ParticleSystem({
        duration: 0.14,
        looping: false,
        worldSpace: true,
        shape: new ConeEmitter({ radius: 0.05, angle: 0.42, thickness: 0.6 }),
        emissionOverTime: new ConstantValue(0),
        emissionBursts: [
          {
            time: 0,
            count: new ConstantValue(14),
            cycle: 1,
            interval: 0,
            probability: 1,
          },
        ],
        startLife: new IntervalValue(0.03, 0.08),
        startSpeed: new IntervalValue(3, 10),
        startSize: new IntervalValue(0.07, 0.2),
        startColor: new ConstantColor(new Vector4(1, 0.78, 0.3, 1)),
        material,
        behaviors: [fadeOverLife()],
      }),
    [material],
  );

  const systems = useQuarksSystemPool(POOL_SIZE, createSystem, [createSystem]);

  useFxEvent("shot", (event) => {
    const flash = getWeaponFx(event.weapon).muzzleFlash;
    if (!flash) return;

    const scaleBoost = event.fireRole === "suppression" ? 1.3 : 1;
    const system = systems[cursor.current++ % systems.length];
    system.duration = flash.duration;
    const sizeGen = system.startSize as IntervalValue;
    sizeGen.a = flash.size * 0.45 * scaleBoost;
    sizeGen.b = flash.size * 0.9 * scaleBoost;
    setStartColor(system, flash.color);
    placeSystem(system, event.origin, event.direction);
    system.restart();

    // Short-lived warm flash PointLight illuminating hood, cab, and nearby dunes
    const lightIndex = lightCursor.current++ % LIGHT_POOL_SIZE;
    const light = lightRefs.current[lightIndex];
    const state = lightStates.current[lightIndex];
    if (light && state) {
      light.position.copy(event.origin);
      const baseIntensity = isNightRef.current ? 18 : 10;
      state.peak = baseIntensity * (0.9 + Math.random() * 0.25) * scaleBoost;
      state.remaining = FLASH_LIGHT_DURATION;
      light.intensity = state.peak;
    }
  });

  useFxEvent("clear", () => {
    for (const system of systems) system.stop();
    for (let i = 0; i < LIGHT_POOL_SIZE; i += 1) {
      lightStates.current[i].remaining = 0;
      const light = lightRefs.current[i];
      if (light) light.intensity = 0;
    }
  });

  useGameFrame((_, delta) => {
    for (let i = 0; i < LIGHT_POOL_SIZE; i += 1) {
      const state = lightStates.current[i];
      if (state.remaining <= 0) continue;
      state.remaining = Math.max(0, state.remaining - delta);
      const light = lightRefs.current[i];
      if (light) {
        light.intensity = state.peak * (state.remaining / FLASH_LIGHT_DURATION);
      }
    }
  }, "vfx");

  return (
    <>
      {Array.from({ length: LIGHT_POOL_SIZE }, (_, index) => (
        <pointLight
          key={index}
          ref={(light) => {
            lightRefs.current[index] = light;
          }}
          color="#ff8833"
          distance={14}
          intensity={0}
          decay={2}
        />
      ))}
    </>
  );
}
