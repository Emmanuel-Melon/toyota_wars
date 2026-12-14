// apps/toyota-wars/feature/effects/projectile-explosion.fx.tsx
"use client";

import { useCallback, useRef } from "react";
import { useQuarksSystemPool } from "@/store/quarks/quarks-selectors";
import { placeSystem } from "../fx-utils";
import {
  createExplosionSmoke,
  createFireball,
  createSparks,
  setExplosionScale,
  useExplosionMaterials,
} from "../explosion-recipe";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useGameFrame } from "@/render-loop";
import {
  addSmokeCloud,
  clearSmokeClouds,
  tickSmokeClouds,
} from "@toyota/combat";
import { getWeaponFx } from "@/lib/fx/fx.config";
import type { EffectProps } from "../effects.types";

const POOL_SIZE = 12;

export function ProjectileExplosionFx({ paused }: EffectProps) {
  const cursor = useRef(0);
  const materials = useExplosionMaterials();

  const createFireballSystem = useCallback(
    () => createFireball(materials.fireball),
    [materials],
  );
  const createSmokeSystem = useCallback(
    () => createExplosionSmoke(materials.smoke),
    [materials],
  );
  const createSparkSystem = useCallback(
    () => createSparks(materials.sparks),
    [materials],
  );

  const fireballs = useQuarksSystemPool(POOL_SIZE, createFireballSystem, [
    createFireballSystem,
  ]);
  const smoke = useQuarksSystemPool(POOL_SIZE, createSmokeSystem, [
    createSmokeSystem,
  ]);
  const sparks = useQuarksSystemPool(POOL_SIZE, createSparkSystem, [
    createSparkSystem,
  ]);

  useFxEvent("explosion", (event) => {
    const spec = getWeaponFx(event.weapon).explosion;
    if (!spec) return;

    const index = cursor.current++ % POOL_SIZE;
    const fireballSystem = fireballs[index];
    const smokeSystem = smoke[index];
    const sparkSystem = sparks[index];
    const layers = {
      fireball: fireballSystem,
      smoke: smokeSystem,
      sparks: sparkSystem,
    };

    setExplosionScale(layers, spec.scale);
    fireballSystem.duration = spec.fireDuration;
    sparkSystem.duration = 1.5;
    if (spec.smoke) smokeSystem.duration = spec.smoke.lifetime;
    materials.fireball.color.set(spec.color);
    materials.sparks.color.set(spec.color);

    placeSystem(fireballSystem, event.position);
    fireballSystem.restart();
    placeSystem(sparkSystem, event.position);
    sparkSystem.restart();
    if (spec.smoke) {
      placeSystem(smokeSystem, event.position);
      smokeSystem.restart();

      const cloudPosition = event.position.clone();
      cloudPosition.y += 0.6;
      addSmokeCloud({
        position: cloudPosition,
        radius: spec.smoke.radius,
        height: spec.smoke.height,
        remaining: spec.smoke.lifetime,
        team: event.team,
      });
    }
  });

  useFxEvent("clear", () => {
    clearSmokeClouds();
    for (const system of fireballs) system.stop();
    for (const system of smoke) system.stop();
    for (const system of sparks) system.stop();
  });

  useGameFrame((_, delta) => {
    if (!paused) tickSmokeClouds(delta);
  }, "projectiles");

  return null;
}
