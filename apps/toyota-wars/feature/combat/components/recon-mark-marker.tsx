"use client";

import { useRef } from "react";
import { CylinderGeometry, RingGeometry } from "three";
import type * as THREE from "three";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useReconMarks } from "@/store/combat/combat-selectors";
import { useGameFrame } from "@/render-loop";

const RING_GEOMETRY = new RingGeometry(2.4, 3.1, 40);
const BEAM_GEOMETRY = new CylinderGeometry(0.07, 0.07, 12, 8);

function ReconMark({ x, z, index }: { x: number; z: number; index: number }) {
  const arena = useArenaRuntime();
  const markerRef = useRef<THREE.Group>(null);

  useGameFrame(({ clock }) => {
    const marker = markerRef.current;
    if (!marker) return;
    const y = arena.terrain.getHeight(x, z);
    marker.position.set(x, y, z);
    marker.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3 + index * 0.7) * 0.04);
  }, "presentation");

  return (
    <group ref={markerRef}>
      <mesh
        position={[0, 0.08, 0]}
        rotation-x={-Math.PI / 2}
        renderOrder={12}
        geometry={RING_GEOMETRY}
      >
        <meshBasicMaterial
          color="#f97316"
          transparent
          opacity={0.92}
          toneMapped={false}
          depthWrite={false}
          depthTest={false}
          fog={false}
        />
      </mesh>
      <mesh position={[0, 6, 0]} renderOrder={12} geometry={BEAM_GEOMETRY}>
        <meshBasicMaterial
          color="#f97316"
          transparent
          opacity={0.35}
          toneMapped={false}
          depthWrite={false}
          depthTest={false}
          fog={false}
        />
      </mesh>
    </group>
  );
}

export function ReconMarkMarkers() {
  const marks = useReconMarks();
  if (marks.length === 0) return null;

  return (
    <>
      {marks.map((mark, index) => (
        <ReconMark key={mark.id} x={mark.x} z={mark.z} index={index} />
      ))}
    </>
  );
}
