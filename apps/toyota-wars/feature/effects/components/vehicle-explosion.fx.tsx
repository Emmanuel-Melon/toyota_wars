// apps/toyota-wars/feature/effects/vehicle-explosion.fx.tsx
"use client";

import { useCallback, useRef } from "react";
import * as THREE from "three";
import { useQuarksSystemPool } from "@/store/quarks/quarks-selectors";
import { placeSystem } from "../fx-utils";
import {
  createExplosionFlash,
  createExplosionSmoke,
  createFireball,
  createSparks,
  setExplosionScale,
  useExplosionMaterials,
} from "../explosion-recipe";
import { useFxEvent } from "@/store/fx/fx-selectors";

const POOL_SIZE = 12;
const POSITION = new THREE.Vector3();

export function VehicleExplosionFx() {
  const cursor = useRef(0);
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
  const sparks = useQuarksSystemPool(POOL_SIZE, createSparkSystem, [
    createSparkSystem,
  ]);

  useFxEvent("vehicleDestroyed", (event) => {
    const index = cursor.current++ % POOL_SIZE;
    const flashSystem = flashes[index];
    const fireballSystem = fireballs[index];
    const smokeSystem = smoke[index];
    const sparkSystem = sparks[index];
    setExplosionScale(
      {
        flash: flashSystem,
        fireball: fireballSystem,
        smoke: smokeSystem,
        sparks: sparkSystem,
      },
      1.35,
    );
    POSITION.copy(event.position);
    POSITION.y += 0.7;
    placeSystem(flashSystem, POSITION);
    flashSystem.restart();
    placeSystem(fireballSystem, POSITION);
    fireballSystem.restart();
    placeSystem(smokeSystem, POSITION);
    smokeSystem.restart();
    placeSystem(sparkSystem, POSITION);
    sparkSystem.restart();
  });

  useFxEvent("clear", () => {
    for (const system of flashes) system.stop();
    for (const system of fireballs) system.stop();
    for (const system of smoke) system.stop();
    for (const system of sparks) system.stop();
  });

  return null;
}
