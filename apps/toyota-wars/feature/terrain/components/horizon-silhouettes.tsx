"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";

export interface HorizonSilhouettesProps {
  bound: number;
  seed: number;
  color: string;
}

const SEGMENTS = 96;
const BASE_Y = -45;

/**
 * Deterministic desert mesa/dune profile height along azimuth angle `theta`.
 * Combines broad rolling dunes with occasional flat-topped Sahel/Kordofan mesas.
 */
function sampleMesaHeight(theta: number, seed: number): number {
  const s1 = seed * 0.137;
  const s2 = seed * 0.293;
  const dune =
    Math.sin(theta * 3 + s1) * 14 +
    Math.sin(theta * 7 - s2) * 9 +
    Math.cos(theta * 13 + s1 * 1.7) * 5;
  const ridge = Math.max(0, dune + 24);

  // Occasional flat-topped desert mesas
  const mesaWave = Math.sin(theta * 5 + s2 * 1.3) * Math.cos(theta * 2 - s1);
  const mesaMask = THREE.MathUtils.smoothstep(mesaWave, 0.32, 0.52);
  const mesaHeight = mesaMask * 38;

  return Math.max(12, ridge + mesaHeight);
}

function buildHorizonRingGeometry(
  radius: number,
  seed: number,
): THREE.BufferGeometry {
  const vertexCount = (SEGMENTS + 1) * 2;
  const positions = new Float32Array(vertexCount * 3);
  const indices: number[] = [];

  for (let i = 0; i <= SEGMENTS; i += 1) {
    const t = i / SEGMENTS;
    const theta = t * Math.PI * 2;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // Slight radial undulation so the ring reads as layered distant terrain.
    const radialJitter =
      Math.sin(theta * 4 + seed * 0.11) * 45 +
      Math.cos(theta * 9 - seed * 0.23) * 20;
    const r = radius + radialJitter;
    const x = cos * r;
    const z = sin * r;
    const topY = sampleMesaHeight(theta, seed);

    const baseOffset = i * 2 * 3;
    positions[baseOffset] = x;
    positions[baseOffset + 1] = BASE_Y;
    positions[baseOffset + 2] = z;

    const topOffset = (i * 2 + 1) * 3;
    positions[topOffset] = x;
    positions[topOffset + 1] = topY;
    positions[topOffset + 2] = z;
  }

  // Face inward toward the arena center: (b1 - b0) x (t0 - b0) points (-cos, 0, -sin).
  for (let i = 0; i < SEGMENTS; i += 1) {
    const b0 = i * 2;
    const t0 = b0 + 1;
    const b1 = b0 + 2;
    const t1 = b0 + 3;
    indices.push(b0, b1, t0, t0, b1, t1);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeBoundingSphere();
  return geometry;
}

export function HorizonSilhouettes({
  bound,
  seed,
  color,
}: HorizonSilhouettesProps) {
  // Keep outside playable square corners (bound * sqrt(2)) and safely inside camera far (3200 m).
  const radius = Math.min(2850, Math.max(bound * 1.48, 1250));

  const geometry = useMemo(
    () => buildHorizonRingGeometry(radius, seed),
    [radius, seed],
  );

  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color,
        fog: true,
        side: THREE.FrontSide,
        depthWrite: true,
      }),
    // Color is updated imperatively below to avoid material re-creation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    material.color.set(color);
  }, [color, material]);

  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );

  useEffect(
    () => () => {
      material.dispose();
    },
    [material],
  );

  return (
    <mesh
      name="env:horizonSilhouettes"
      geometry={geometry}
      material={material}
      castShadow={false}
      receiveShadow={false}
      frustumCulled={false}
    />
  );
}
