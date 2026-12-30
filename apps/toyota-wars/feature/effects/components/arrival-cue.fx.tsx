// apps/toyota-wars/feature/effects/components/arrival-cue.fx.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useGameFrame } from "@/render-loop";
import type { EffectProps } from "../effects.types";

const POOL_SIZE = 4;
const PLUME_PUFFS = 3;
const TOTAL_LIFE_EXTRA_SEC = 2.6;

type ArrivalSlot = {
  active: boolean;
  elapsed: number;
  totalDuration: number;
  baseY: number;
  group: THREE.Group | null;
  puffs: Array<THREE.Sprite | null>;
};

function createDustPlumeTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const half = size * 0.5;
    const grad = ctx.createRadialGradient(half, half, 2, half, half, half);
    grad.addColorStop(0, "rgba(214, 184, 138, 0.85)");
    grad.addColorStop(0.45, "rgba(182, 152, 108, 0.5)");
    grad.addColorStop(1, "rgba(160, 132, 92, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Renders a tall vertical desert dust plume rising at a queued convoy spawn
 * point 1.5s before enemy vehicles crest a ridge or enter from fog distance.
 */
export function ArrivalCueFx({ paused }: EffectProps) {
  const cursor = useRef(0);
  const slots = useRef<ArrivalSlot[]>(
    Array.from({ length: POOL_SIZE }, () => ({
      active: false,
      elapsed: 0,
      totalDuration: 4,
      baseY: 0,
      group: null,
      puffs: new Array<THREE.Sprite | null>(PLUME_PUFFS).fill(null),
    })),
  );

  const texture = useMemo(() => createDustPlumeTexture(), []);
  const materials = useMemo(
    () =>
      Array.from(
        { length: POOL_SIZE },
        () =>
          new THREE.SpriteMaterial({
            map: texture,
            color: "#d4b88c",
            transparent: true,
            opacity: 0,
            depthWrite: false,
          }),
      ),
    [texture],
  );

  useEffect(
    () => () => {
      texture.dispose();
      for (const m of materials) m.dispose();
    },
    [materials, texture],
  );

  useFxEvent("arrivalCue", (event) => {
    const index = cursor.current++ % POOL_SIZE;
    const slot = slots.current[index];
    slot.active = true;
    slot.elapsed = 0;
    slot.totalDuration = Math.max(1.5, event.duration) + TOTAL_LIFE_EXTRA_SEC;
    slot.baseY = event.position.y;

    materials[index].color.set(event.isAmbush ? "#e2be8a" : "#c7ae84");

    if (slot.group) {
      slot.group.position.copy(event.position);
      slot.group.visible = true;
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
      if (slot.elapsed >= slot.totalDuration) {
        slot.active = false;
        if (slot.group) slot.group.visible = false;
        continue;
      }

      const t = slot.elapsed / slot.totalDuration;
      const fadeIn = Math.min(1, t / 0.2);
      const fadeOut = t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.45) : 1;
      materials[i].opacity = 0.62 * fadeIn * fadeOut;

      for (let p = 0; p < PLUME_PUFFS; p += 1) {
        const sprite = slot.puffs[p];
        if (!sprite) continue;
        const heightOffset = 3.5 + p * 6.5 + t * (10 + p * 4.5);
        const lateralDrift = (p - 1) * (1.8 + t * 3.2);
        const scale = 8 + p * 3.5 + t * 14;
        sprite.position.set(lateralDrift, heightOffset, -lateralDrift * 0.5);
        sprite.scale.set(scale, scale * 1.15, 1);
      }
    }
  }, "vfx");

  return (
    <group name="fx:arrivalCue">
      {Array.from({ length: POOL_SIZE }, (_, i) => (
        <group
          key={i}
          visible={false}
          ref={(group) => {
            slots.current[i].group = group;
          }}
        >
          {Array.from({ length: PLUME_PUFFS }, (_, p) => (
            <sprite
              key={p}
              material={materials[i]}
              ref={(sprite) => {
                slots.current[i].puffs[p] = sprite;
              }}
            />
          ))}
        </group>
      ))}
    </group>
  );
}
