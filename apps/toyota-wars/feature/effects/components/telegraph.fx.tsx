// apps/toyota-wars/feature/effects/components/telegraph.fx.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useGameFrame } from "@/render-loop";
import type { EffectProps } from "../effects.types";

const POOL_SIZE = 4;
const BEAM_LENGTH = 26;
const BEAM_RADIUS = 0.08;
const CORE_MAX_SCALE = 2.6;
const UP = new THREE.Vector3(0, 1, 0);
const DIR_SCRATCH = new THREE.Vector3();

type TelegraphSlot = {
  active: boolean;
  elapsed: number;
  duration: number;
  group: THREE.Group | null;
  sprite: THREE.Sprite | null;
  beam: THREE.Mesh | null;
};

function createGlintTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, "rgba(255, 250, 220, 1)");
    grad.addColorStop(0.24, "rgba(255, 165, 65, 0.92)");
    grad.addColorStop(0.55, "rgba(255, 55, 25, 0.45)");
    grad.addColorStop(1, "rgba(255, 30, 10, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Crisp horizontal/vertical optic-glint flare cross
    ctx.strokeStyle = "rgba(255, 240, 200, 0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(4, half);
    ctx.lineTo(size - 4, half);
    ctx.moveTo(half, 10);
    ctx.lineTo(half, size - 10);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Renders a brief high-visibility optic glint + aiming beam at the Primary
 * Attacker's muzzle during its pre-burst telegraph windup so the player can
 * spot the threat and take evasive action.
 */
export function TelegraphFx({ paused }: EffectProps) {
  const cursor = useRef(0);
  const slots = useRef<TelegraphSlot[]>(
    Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      elapsed: 0,
      duration: 0.55,
      group: null,
      sprite: null,
      beam: null,
    })),
  );

  const glintTexture = useMemo(() => createGlintTexture(), []);
  const beamGeometry = useMemo(() => {
    const geo = new THREE.CylinderGeometry(
      BEAM_RADIUS * 0.2,
      BEAM_RADIUS,
      BEAM_LENGTH,
      6,
      1,
      true,
    );
    // Align cylinder from origin along +Y out to +BEAM_LENGTH
    geo.translate(0, BEAM_LENGTH * 0.5, 0);
    return geo;
  }, []);

  const spriteMaterials = useMemo(
    () =>
      Array.from(
        { length: POOL_SIZE },
        () =>
          new THREE.SpriteMaterial({
            map: glintTexture,
            color: "#ffbb66",
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          }),
      ),
    [glintTexture],
  );

  const beamMaterials = useMemo(
    () =>
      Array.from(
        { length: POOL_SIZE },
        () =>
          new THREE.MeshBasicMaterial({
            color: "#ff3b1f",
            transparent: true,
            opacity: 0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
      ),
    [],
  );

  useEffect(
    () => () => {
      glintTexture.dispose();
      beamGeometry.dispose();
      for (const m of spriteMaterials) m.dispose();
      for (const m of beamMaterials) m.dispose();
    },
    [beamGeometry, beamMaterials, glintTexture, spriteMaterials],
  );

  useFxEvent("telegraph", (event) => {
    const index = cursor.current++ % POOL_SIZE;
    const slot = slots.current[index];
    slot.active = true;
    slot.elapsed = 0;
    slot.duration = Math.max(0.2, event.duration);

    if (slot.group) {
      slot.group.position.copy(event.origin);
      slot.group.visible = true;
    }
    if (slot.beam) {
      DIR_SCRATCH.copy(event.direction).normalize();
      slot.beam.quaternion.setFromUnitVectors(UP, DIR_SCRATCH);
    }
  });

  useFxEvent("clear", () => {
    for (let i = 0; i < POOL_SIZE; i += 1) {
      const slot = slots.current[i];
      slot.active = false;
      if (slot.group) slot.group.visible = false;
    }
  });

  useGameFrame((_, delta) => {
    if (paused) return;
    for (let i = 0; i < POOL_SIZE; i += 1) {
      const slot = slots.current[i];
      if (!slot.active) continue;

      slot.elapsed += delta;
      if (slot.elapsed >= slot.duration) {
        slot.active = false;
        if (slot.group) slot.group.visible = false;
        continue;
      }

      const t = slot.elapsed / slot.duration;
      // Sharp rise to a bright lock peak at t=0.75, then snap fade as burst fires
      const envelope =
        t < 0.75 ? Math.pow(t / 0.75, 0.6) : Math.max(0, 1 - (t - 0.75) / 0.25);
      const pulse = 0.85 + 0.15 * Math.sin(t * Math.PI * 6);
      const intensity = envelope * pulse;

      spriteMaterials[i].opacity = intensity;
      beamMaterials[i].opacity = intensity * 0.52;

      if (slot.sprite) {
        const scale = 0.7 + CORE_MAX_SCALE * envelope;
        slot.sprite.scale.set(scale, scale, 1);
      }
    }
  }, "vfx");

  return (
    <group name="fx:telegraph">
      {Array.from({ length: POOL_SIZE }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(group) => {
            slots.current[i].group = group;
          }}
        >
          <sprite
            material={spriteMaterials[i]}
            ref={(sprite) => {
              slots.current[i].sprite = sprite;
            }}
          />
          <mesh
            geometry={beamGeometry}
            material={beamMaterials[i]}
            frustumCulled={false}
            ref={(beam) => {
              slots.current[i].beam = beam;
            }}
          />
        </group>
      ))}
    </group>
  );
}
