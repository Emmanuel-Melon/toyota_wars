// packages/models/src/vehicle/components/parts/hood-panel.tsx
"use client";

import { useEffect, useMemo } from "react";
import { SphereGeometry } from "three";
import { STATIC_BATCH_SKIP, StaticBatch } from "../../../static-batch";
import type { HoodPanelVisualProps } from "../../types";
import { createHoodGeometry } from "../../geometry/pickup";
import { Box, Cyl } from "../primitives";
import { getPickupDetailMaterials } from "../pickup/pickup-detail-materials";

let scorchGeometry: SphereGeometry | null = null;
function getScorchGeometry(): SphereGeometry {
  return (scorchGeometry ??= new SphereGeometry(1, 8, 6));
}

const scorchMarks = [
  { x: -0.38, z: 1.62, size: 0.24 },
  { x: 0.3, z: 2.02, size: 0.32 },
  { x: -0.08, z: 2.34, size: 0.2 },
] as const;

const HOOD_START_Z = 1.25;
const SURFACE_LIFT = 0.04;

function hoodSurfaceY(z: number) {
  return 0.84 + ((z - HOOD_START_Z) * (0.66 - 0.84)) / (2.58 - HOOD_START_Z);
}

const numberZ = 1.95;
const numberTilt = Math.atan2(0.18, 1.33);

const VENT_SLATS = [0, 1, 2, 3] as const;
const WIPERS = [
  { pivotX: -0.5, len: 0.46 },
  { pivotX: -0.02, len: 0.4 },
] as const;

export function HoodPanelVisual({
  paintMat,
  damage = 0,
  numberTexture,
  numberColor = "#20261d",
}: HoodPanelVisualProps) {
  const d = getPickupDetailMaterials();
  const hood = useMemo(createHoodGeometry, []);
  useEffect(() => () => hood.dispose(), [hood]);
  const scorchOpacity = damage > 0.01 ? 0.2 + damage * 0.55 : 0;
  const batchKey = `${paintMat.uuid}:${numberTexture?.uuid ?? ""}:${numberColor}`;

  return (
    <group
      position={[0, -damage * 0.012, 0]}
      rotation={[damage * 0.02, 0, damage * 0.025]}
    >
      <StaticBatch batchKey={batchKey}>
        <mesh geometry={hood} material={paintMat} castShadow />

        {/*
          Fittings live in a frame that follows the hood slope:
          local +z runs down the hood from the windshield, local +y is off the surface.
        */}
        <group
          position={[0, hoodSurfaceY(HOOD_START_Z) + SURFACE_LIFT, HOOD_START_Z]}
          rotation={[numberTilt, 0, 0]}
        >
          {/* rear hood seal under the windshield */}
          <Box p={[0, 0, 0.02]} s={[1.5, 0.012, 0.035]} m={d.gasket} shadow={false} />

          {/* parked wipers */}
          {WIPERS.map(({ pivotX, len }) => (
            <group key={pivotX} position={[pivotX, 0.012, 0.08]}>
              <Cyl p={[0, 0, 0]} r={0.014} len={0.03} m={d.steel} segments={8} shadow={false} />
              <Box p={[len / 2, 0.012, 0]} s={[len, 0.008, 0.01]} m={d.steel} shadow={false} />
              <Box p={[len / 2, 0.004, 0.012]} s={[len, 0.012, 0.02]} m={d.gasket} shadow={false} />
            </group>
          ))}

          {/* washer nozzles */}
          {[-0.12, 0.12].map((x) => (
            <Box key={x} p={[x, 0.004, 0.17]} s={[0.02, 0.01, 0.014]} m={d.steel} shadow={false} />
          ))}

          {/* louvre vents */}
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.5, 0, 0.5]}>
              <Box p={[0, -0.002, 0.07]} s={[0.32, 0.006, 0.2]} m={d.gasket} shadow={false} />
              {VENT_SLATS.map((i) => (
                <Box
                  key={i}
                  p={[0, 0.006, i * 0.045]}
                  s={[0.3, 0.014, 0.018]}
                  m={paintMat}
                  shadow={false}
                />
              ))}
            </group>
          ))}

          {/* hood latch at the nose */}
          <Box p={[0, 0.006, 1.2]} s={[0.09, 0.016, 0.05]} m={d.reflector} shadow={false} />
          <Box p={[0, 0.012, 1.215]} s={[0.03, 0.012, 0.03]} m={d.steel} shadow={false} />
        </group>

        {numberTexture && (
          <group
            position={[0, hoodSurfaceY(numberZ) + 0.06, numberZ]}
            rotation={[-Math.PI / 2 + numberTilt, 0, 0]}
          >
            <mesh rotation={[0, 0, Math.PI]}>
              <planeGeometry args={[0.55, 0.3]} />
              <meshBasicMaterial
                map={numberTexture}
                color={numberColor}
                transparent
                alphaTest={0.08}
                depthWrite={false}
                polygonOffset
                polygonOffsetFactor={-2}
                toneMapped={false}
              />
            </mesh>
          </group>
        )}
      </StaticBatch>
      {damage > 0.01 &&
        scorchMarks.map(({ x, z, size }) => (
          <mesh
            key={`${x}:${z}`}
            position={[x, hoodSurfaceY(z) + 0.055, z]}
            scale={[size, 0.018, size * 0.65]}
            geometry={getScorchGeometry()}
            userData={{ [STATIC_BATCH_SKIP]: true }}
          >
            <meshStandardMaterial
              color="#100c08"
              roughness={1}
              transparent
              opacity={scorchOpacity}
              depthWrite={false}
            />
          </mesh>
        ))}
    </group>
  );
}
