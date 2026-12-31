"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { STATIC_BATCH_SKIP } from "@toyota/models";
import { isPartDestroyed } from "@toyota/combat";
import { useVehicleDamage } from "@/store/vehicle/vehicle-selectors";
import { hashUnitId } from "@/feature/vehciles/hooks/use-wreck-visual";
import { easeOutCubic } from "./helpers";
import { PartDebris } from "./part-debris";
import type { FallenPartProps, V3 } from "./types";

const ZERO_V3: V3 = [0, 0, 0];
const DEFAULT_SPIN: V3 = [0.8, 0.6, 1.2];

/**
 * Detaches `children` from the vehicle once the part is destroyed and
 * animates them falling, spinning, and scattering. Renders a static debris
 * visual once they land.
 */
export function FallenPart({
  part,
  position,
  rotation = ZERO_V3,
  drop,
  spin = DEFAULT_SPIN,
  debris,
  debrisColor,
  forceDetach = false,
  scatter = 0,
  children,
}: FallenPartProps) {
  const { partHealth, maxHealth } = useVehicleDamage();
  const groupRef = useRef<THREE.Group>(null);
  const progress = useRef(0);
  const landedRef = useRef(false);
  const [landed, setLanded] = useState(false);

  const destroyed =
    forceDetach || isPartDestroyed(partHealth?.[part], part, maxHealth);

  const posX = position[0];
  const posY = position[1];
  const posZ = position[2];
  const rotX = rotation[0];
  const rotY = rotation[1];
  const rotZ = rotation[2];

  const scatterOffset = useMemo<V3>(
    () =>
      scatter > 0
        ? [
            (hashUnitId(`${part}:scatterX`) - 0.5) * 2 * scatter,
            0,
            (hashUnitId(`${part}:scatterZ`) - 0.5) * 2 * scatter,
          ]
        : [0, 0, 0],
    [part, scatter],
  );

  useEffect(() => {
    if (!destroyed) {
      progress.current = 0;
      if (landedRef.current) {
        landedRef.current = false;
        setLanded(false);
      }
      const group = groupRef.current;
      if (group) {
        group.visible = true;
        group.position.set(posX, posY, posZ);
        group.rotation.set(rotX, rotY, rotZ);
      }
    }
  }, [destroyed, posX, posY, posZ, rotX, rotY, rotZ]);

  useFrame((_, delta) => {
    const target = destroyed ? 1 : 0;
    const prev = progress.current;
    if (prev === target) return;

    let next = THREE.MathUtils.damp(prev, target, 5, delta);
    if (Math.abs(next - target) < 0.001) next = target;
    progress.current = next;

    const t = easeOutCubic(next);
    const group = groupRef.current;
    if (group) {
      group.visible = next < 0.94;
      group.position.set(
        posX + scatterOffset[0],
        posY - drop * t,
        posZ + scatterOffset[2],
      );
      group.rotation.set(
        rotX + spin[0] * t,
        rotY + spin[1] * t,
        rotZ + spin[2] * t,
      );
    }
    if (destroyed && !landedRef.current && next > 0.76) {
      landedRef.current = true;
      setLanded(true);
    }
  });

  return (
    <>
      <group
        ref={groupRef}
        position={position}
        rotation={rotation}
        userData={{ [STATIC_BATCH_SKIP]: true }}
      >
        {children}
      </group>
      {landed && (
        <PartDebris
          kind={debris}
          position={[
            position[0] + scatterOffset[0],
            position[1] - drop,
            position[2] + scatterOffset[2],
          ]}
          rotation={rotation}
          color={debrisColor}
        />
      )}
    </>
  );
}
