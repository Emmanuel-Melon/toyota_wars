"use client";

import { useRef } from "react";
import { useGameFrame } from "@/render-loop";
import { CylinderGeometry, RingGeometry } from "three";
import type * as THREE from "three";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useCombatTargeting } from "@/store/combat/combat-selectors";

const RING_GEOMETRY = new RingGeometry(2.2, 2.8, 40);
const BEAM_GEOMETRY = new CylinderGeometry(0.06, 0.06, 10, 8);

export function AllyMoveMarker() {
  const { allyMoveOrder } = useCombatTargeting();
  const arena = useArenaRuntime();
  const markerRef = useRef<THREE.Group>(null);

  useGameFrame(({ clock }) => {
    const marker = markerRef.current;
    if (!marker || !allyMoveOrder) return;
    const { x, z } = allyMoveOrder.point;
    const y = arena.terrain.getHeight(x, z);
    marker.position.set(x, y, z);
    marker.scale.setScalar(1 + Math.sin(clock.elapsedTime * 4) * 0.05);
  }, "presentation");

  if (!allyMoveOrder) return null;

  return (
    <group ref={markerRef}>
      <mesh
        position={[0, 0.08, 0]}
        rotation-x={-Math.PI / 2}
        renderOrder={12}
        geometry={RING_GEOMETRY}
      >
        <meshBasicMaterial
          color="#4fd1c5"
          transparent
          opacity={0.9}
          toneMapped={false}
          depthWrite={false}
          depthTest={false}
          fog={false}
        />
      </mesh>
      <mesh position={[0, 5, 0]} renderOrder={12} geometry={BEAM_GEOMETRY}>
        <meshBasicMaterial
          color="#4fd1c5"
          transparent
          opacity={0.3}
          toneMapped={false}
          depthWrite={false}
          depthTest={false}
          fog={false}
        />
      </mesh>
    </group>
  );
}
