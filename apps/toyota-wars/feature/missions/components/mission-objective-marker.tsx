"use client";

import { Billboard } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import { useGameFrame } from "@/render-loop";
import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  RingGeometry,
} from "three";
import type * as THREE from "three";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useMission } from "@/store/missions/mission-selectors";

const ZONE_COLOR = "#d27a38";
const ZONE_HIGHLIGHT = "#ffd27a";
const ICON_BACKDROP = "#171611";
const CIRCLE_GEOMETRY = new CircleGeometry(1, 96);
const BEAM_GEOMETRY = new CylinderGeometry(1, 1, 1, 8);
const ICON_CIRCLE_GEOMETRY = new CircleGeometry(0.82, 28);
const ICON_BOX_GEOMETRY = new BoxGeometry(1, 1, 1);

export function MissionObjectiveMarker() {
  const { activeObjective } = useMission();
  const arena = useArenaRuntime();
  const beaconRef = useRef<THREE.Group>(null);
  const point = activeObjective?.targetPoint ?? null;
  const groundY = point ? arena.terrain.getHeight(point.x, point.z) : 0;

  useGameFrame(({ clock }) => {
    const beacon = beaconRef.current;
    if (!beacon) return;
    const pulse = 1 + Math.sin(clock.elapsedTime * 2.1) * 0.035;
    beacon.scale.setScalar(pulse);
  }, "presentation");

  const radius = activeObjective?.radius ?? 0;
  const innerRadius = Math.max(0.1, radius - 0.45);
  const ringGeometry = useMemo(
    () => (radius > 0 ? new RingGeometry(innerRadius, radius, 96) : null),
    [innerRadius, radius],
  );
  useEffect(() => () => ringGeometry?.dispose(), [ringGeometry]);

  if (!point || !activeObjective || radius <= 0 || !ringGeometry) return null;

  return (
    <group position={[point.x, groundY, point.z]}>
      <mesh
        position={[0, 0.06, 0]}
        rotation-x={-Math.PI / 2}
        scale={[radius, radius, 1]}
        renderOrder={10}
        geometry={CIRCLE_GEOMETRY}
      >
        <meshBasicMaterial
          color={ZONE_COLOR}
          transparent
          opacity={0.08}
          toneMapped={false}
          depthWrite={false}
          depthTest={false}
          fog={false}
        />
      </mesh>
      <mesh
        position={[0, 0.08, 0]}
        rotation-x={-Math.PI / 2}
        renderOrder={11}
        geometry={ringGeometry}
      >
        <meshBasicMaterial
          color={ZONE_HIGHLIGHT}
          transparent
          opacity={0.9}
          toneMapped={false}
          depthWrite={false}
          depthTest={false}
          fog={false}
        />
      </mesh>
      <group ref={beaconRef}>
        <mesh
          position={[0, 5.5, 0]}
          scale={[0.09, 11, 0.09]}
          renderOrder={12}
          geometry={BEAM_GEOMETRY}
        >
          <meshBasicMaterial
            color={ZONE_COLOR}
            transparent
            opacity={0.26}
            toneMapped={false}
            depthWrite={false}
            depthTest={false}
            fog={false}
          />
        </mesh>
        <Billboard position={[0, 11.5, 0]}>
          <mesh renderOrder={13} geometry={ICON_CIRCLE_GEOMETRY}>
            <meshBasicMaterial
              color={ICON_BACKDROP}
              transparent
              opacity={0.78}
              toneMapped={false}
              depthWrite={false}
              depthTest={false}
              fog={false}
            />
          </mesh>
          <group position={[0, 0, 0.02]}>
            <mesh
              position={[-0.2, 0, 0]}
              scale={[0.08, 0.72, 0.06]}
              renderOrder={14}
              geometry={ICON_BOX_GEOMETRY}
            >
              <meshBasicMaterial
                color="#f3e9d2"
                toneMapped={false}
                depthWrite={false}
                depthTest={false}
                fog={false}
              />
            </mesh>
            <mesh
              position={[0.12, 0.17, 0]}
              scale={[0.52, 0.3, 0.06]}
              renderOrder={14}
              geometry={ICON_BOX_GEOMETRY}
            >
              <meshBasicMaterial
                color={ZONE_COLOR}
                toneMapped={false}
                depthWrite={false}
                depthTest={false}
                fog={false}
              />
            </mesh>
          </group>
        </Billboard>
      </group>
    </group>
  );
}
