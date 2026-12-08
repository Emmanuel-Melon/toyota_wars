// components/plains/three/health-bar.tsx
"use client";

import { Billboard, Text } from "@react-three/drei";
import { RingGeometry } from "three";

/** Arc geometry: a ring segment whose midpoint sits at the local origin. */
const RADIUS = 1.5; // bigger radius = flatter arc
const SPAN = (85 * Math.PI) / 180; // angular width of the arc
const THICKNESS = 0.2; // background band
const FILL_THICKNESS = 0.14; // health band, inset inside the background
const STEPS = 48; // fill resolution; geometries are shared across every bar
const TOP = Math.PI / 2;
const LEFT_END = TOP + SPAN / 2;

/** Centre of the ring sits below the bar, so the arc bulges upward. */
const ARC_OFFSET_Y = -RADIUS;

const BACKGROUND_GEOMETRY = new RingGeometry(
  RADIUS - THICKNESS / 2,
  RADIUS + THICKNESS / 2,
  48,
  1,
  TOP - SPAN / 2,
  SPAN,
);

const fillCache = new Map<number, RingGeometry>();

/** Fill anchored to the left end, so it drains from the right. */
function getFillGeometry(step: number) {
  let geo = fillCache.get(step);
  if (!geo) {
    const length = SPAN * (step / STEPS);
    geo = new RingGeometry(
      RADIUS - FILL_THICKNESS / 2,
      RADIUS + FILL_THICKNESS / 2,
      Math.max(2, Math.ceil((48 * step) / STEPS)),
      1,
      LEFT_END - length,
      length,
    );
    fillCache.set(step, geo);
  }
  return geo;
}

export function HealthBar({
  value,
  max,
  color,
  level,
  position = [0, 2.6, 0],
}: {
  value: number;
  max: number;
  color: string;
  /** Small number shown above the arc */
  level?: number;
  position?: [number, number, number];
}) {
  const ratio = Math.max(0, Math.min(1, value / max));
  // ceil so any remaining health always shows at least one step
  const step = Math.ceil(ratio * STEPS);

  return (
    <Billboard position={position}>
      <mesh
        position={[0, ARC_OFFSET_Y, 0]}
        renderOrder={1}
        geometry={BACKGROUND_GEOMETRY}
      >
        <meshBasicMaterial
          color="#1b1a16"
          transparent
          opacity={0.7}
          toneMapped={false}
          depthWrite={false}
          depthTest={false}
        />
      </mesh>

      {step > 0 && (
        <mesh
          position={[0, ARC_OFFSET_Y, 0.01]}
          renderOrder={2}
          geometry={getFillGeometry(step)}
        >
          <meshBasicMaterial
            color={color}
            transparent
            toneMapped={false}
            depthWrite={false}
            depthTest={false}
          />
        </mesh>
      )}

      {level !== undefined && (
        <Text
          position={[0, 0.3, 0.02]}
          fontSize={0.26}
          color="#f2efe4"
          outlineWidth={0.03}
          outlineColor="#1b1a16"
          anchorX="center"
          anchorY="middle"
          renderOrder={3}
          material-depthTest={false}
          material-toneMapped={false}
        >
          {level}
        </Text>
      )}
    </Billboard>
  );
}
