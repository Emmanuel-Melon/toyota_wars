// apps/toyota-wars/feature/effects/components/tracer.fx.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TIME_OF_DAY } from "@toyota/missions";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useGameFrame } from "@/render-loop";
import { useMission } from "@/store/missions/mission-selectors";
import { getWeaponFx } from "@/lib/fx/fx.config";
import type { EffectProps } from "../effects.types";

const MAX_TRACERS = 160;

// Color-coded HDR linear RGB multipliers (> 1.0 triggers selective UnrealBloomPass):
// Outgoing ally/player = warm yellow-white (#ffe680); incoming enemy = sharp red-orange (#ff4522).
const HDR_ALLY_DAY = new THREE.Color("#ffe680").multiplyScalar(3.4);
const HDR_ALLY_NIGHT = new THREE.Color("#ffe680").multiplyScalar(4.3);
const HDR_ENEMY_DAY = new THREE.Color("#ff4522").multiplyScalar(3.6);
const HDR_ENEMY_NIGHT = new THREE.Color("#ff4522").multiplyScalar(4.6);
const HDR_PRIMARY_DAY = new THREE.Color("#ff3a18").multiplyScalar(4.1);
const HDR_PRIMARY_NIGHT = new THREE.Color("#ff3a18").multiplyScalar(5.0);
const HDR_SUPPRESSION_DAY = new THREE.Color("#ff2d12").multiplyScalar(4.7);
const HDR_SUPPRESSION_NIGHT = new THREE.Color("#ff2d12").multiplyScalar(5.6);

const FORWARD_Z = new THREE.Vector3(0, 0, 1);
const _dir = new THREE.Vector3();
const _step = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _matrix = new THREE.Matrix4();

type ActiveTracer = {
  active: boolean;
  slot: number;
  previous: THREE.Vector3;
  travel: number;
  age: number;
  igniteDist: number;
  burnTime: number;
  width: number;
  length: number;
  color: THREE.Color;
};

/**
 * Single-draw-call pooled HDR tracer renderer (`InstancedMesh` of tapered
 * unlit cylinders). Tracks active ballistic projectiles 1:1 and scales length
 * & HDR intensity automatically for day vs. night missions.
 */
export function TracerFx({ projectiles, paused }: EffectProps) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const cursorRef = useRef(0);
  const shotCountsRef = useRef(new Map<string, number>());
  const poolRef = useRef<ActiveTracer[]>(
    Array.from({ length: MAX_TRACERS }, () => ({
      active: false,
      slot: -1,
      previous: new THREE.Vector3(),
      travel: 0,
      age: 0,
      igniteDist: 0,
      burnTime: 0,
      width: 1,
      length: 3,
      color: new THREE.Color(4.5, 2.4, 0.65),
    })),
  );

  const { mission } = useMission();
  const isNightRef = useRef(mission?.timeOfDay === TIME_OF_DAY.NIGHT);
  isNightRef.current = mission?.timeOfDay === TIME_OF_DAY.NIGHT;

  const { geometry, material } = useMemo(() => {
    // Tapered glowing streak (~0.08m diameter at base, bright tip at z=0, trailing to z=-1)
    const geo = new THREE.CylinderGeometry(0.022, 0.042, 1.0, 6, 1, true);
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0, -0.5);

    const mat = new THREE.MeshBasicMaterial({
      color: "#ffffff",
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    return { geometry: geo, material: mat };
  }, []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (mesh) {
      mesh.count = 0;
    }
    return () => {
      geometry.dispose();
      material.dispose();
    };
  }, [geometry, material]);

  useFxEvent("shot", (event) => {
    const tracer = getWeaponFx(event.weapon).tracer;
    if (!tracer) return;

    const isSuppression = event.fireRole === "suppression";
    const isPrimary = event.fireRole === "primary";
    const key = `${event.weapon}:${event.barrel}`;
    const count = (shotCountsRef.current.get(key) ?? 0) + 1;
    shotCountsRef.current.set(key, count);
    const every = isSuppression || isPrimary ? 1 : tracer.every;
    if (count % every !== 0) return;

    const isNight = isNightRef.current;
    const widthScale =
      (isNight ? 1.3 : 1.0) *
      (isSuppression ? 1.35 : isPrimary ? 1.15 : 1.0);
    const baseLength = isNight ? 5.2 : 4.0;
    const weaponLengthFactor = THREE.MathUtils.clamp(
      tracer.length / 7,
      0.85,
      1.6,
    );
    const lengthScale =
      baseLength *
      weaponLengthFactor *
      (isSuppression ? 1.35 : isPrimary ? 1.15 : 1.0);

    const entry = poolRef.current[cursorRef.current++ % MAX_TRACERS];
    entry.active = true;
    entry.slot = event.slot;
    entry.previous.copy(event.origin);
    entry.travel = 0;
    entry.age = 0;
    entry.igniteDist = isSuppression
      ? Math.min(tracer.igniteDist, 1.5)
      : isPrimary
        ? Math.min(tracer.igniteDist, 2.0)
        : Math.min(tracer.igniteDist, 2.5);
    entry.burnTime = tracer.burnTime * (isSuppression ? 1.35 : 1.0);
    entry.width = widthScale;
    entry.length = lengthScale;

    if (isSuppression) {
      entry.color.copy(isNight ? HDR_SUPPRESSION_NIGHT : HDR_SUPPRESSION_DAY);
    } else if (isPrimary) {
      entry.color.copy(isNight ? HDR_PRIMARY_NIGHT : HDR_PRIMARY_DAY);
    } else if (event.team === "ally") {
      entry.color.copy(isNight ? HDR_ALLY_NIGHT : HDR_ALLY_DAY);
    } else {
      entry.color.copy(isNight ? HDR_ENEMY_NIGHT : HDR_ENEMY_DAY);
    }
  });

  useFxEvent("clear", () => {
    const pool = poolRef.current;
    for (let i = 0; i < pool.length; i += 1) {
      pool[i].active = false;
    }
    if (meshRef.current) {
      meshRef.current.count = 0;
    }
  });

  useGameFrame((_, delta) => {
    if (paused) return;
    const mesh = meshRef.current;
    if (!mesh) return;

    const pool = poolRef.current;
    let visibleCount = 0;

    for (let i = 0; i < pool.length; i += 1) {
      const entry = pool[i];
      if (!entry.active) continue;

      const projectile = projectiles[entry.slot];
      if (!projectile?.active || entry.age >= entry.burnTime) {
        entry.active = false;
        continue;
      }

      entry.travel += _step
        .subVectors(projectile.position, entry.previous)
        .length();
      entry.previous.copy(projectile.position);
      entry.age += delta;
      if (entry.travel < entry.igniteDist) continue;

      const speedSq = projectile.velocity.lengthSq();
      if (speedSq < 1e-6) continue;
      const speed = Math.sqrt(speedSq);
      _dir.copy(projectile.velocity).multiplyScalar(1 / speed);
      _quat.setFromUnitVectors(FORWARD_Z, _dir);

      // Stretch Z slightly with projectile velocity so high-speed rounds read as crisp streaks
      const speedStretch = THREE.MathUtils.clamp(speed / 700, 0.75, 1.55);
      const visibleLength = Math.min(
        entry.length * speedStretch,
        Math.max(0.7, entry.travel),
      );
      _scale.set(entry.width, entry.width, visibleLength);
      _matrix.compose(projectile.position, _quat, _scale);

      mesh.setMatrixAt(visibleCount, _matrix);
      mesh.setColorAt(visibleCount, entry.color);
      visibleCount += 1;
    }

    mesh.count = visibleCount;
    if (visibleCount > 0) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, "projectiles");

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, MAX_TRACERS]}
      frustumCulled={false}
      castShadow={false}
      receiveShadow={false}
      renderOrder={4}
    />
  );
}
