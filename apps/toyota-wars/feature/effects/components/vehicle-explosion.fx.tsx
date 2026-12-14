// apps/toyota-wars/feature/effects/vehicle-explosion.fx.tsx
"use client";

import { useCallback, useRef } from "react";
import * as THREE from "three";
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

const POOL_SIZE = 12;
const POSITION = new THREE.Vector3();

export function VehicleExplosionFx() {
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

  useFxEvent("vehicleDestroyed", (event) => {
    const index = cursor.current++ % POOL_SIZE;
    const fireballSystem = fireballs[index];
    const smokeSystem = smoke[index];
    const sparkSystem = sparks[index];
    setExplosionScale(
      { fireball: fireballSystem, smoke: smokeSystem, sparks: sparkSystem },
      1,
    );
    POSITION.copy(event.position);
    POSITION.y += 0.7;
    placeSystem(fireballSystem, POSITION);
    fireballSystem.restart();
    placeSystem(smokeSystem, POSITION);
    smokeSystem.restart();
    placeSystem(sparkSystem, POSITION);
    sparkSystem.restart();
  });

  useFxEvent("clear", () => {
    for (const system of fireballs) system.stop();
    for (const system of smoke) system.stop();
    for (const system of sparks) system.stop();
  });

  return null;
}
