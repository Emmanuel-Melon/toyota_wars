// packages/models/src/vehicle/components/parts/hood-panel.tsx
"use client";

import { useEffect, useMemo } from "react";
import { STATIC_BATCH_SKIP, StaticBatch } from "../../../static-batch";
import type { HoodPanelVisualProps } from "../../types";
import { createHoodGeometry } from "../../geometry/pickup";
import { getPickupDetailMaterials } from "../pickup/pickup-detail-materials";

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
          <mesh position={[0, 0, 0.02]} material={d.gasket}>
            <boxGeometry args={[1.5, 0.012, 0.035]} />
          </mesh>

          {/* parked wipers */}
          {WIPERS.map(({ pivotX, len }) => (
            <group key={pivotX} position={[pivotX, 0.012, 0.08]}>
              <mesh material={d.steel}>
                <cylinderGeometry args={[0.014, 0.014, 0.03, 8]} />
              </mesh>
              <mesh position={[len / 2, 0.012, 0]} material={d.steel}>
                <boxGeometry args={[len, 0.008, 0.01]} />
              </mesh>
              <mesh position={[len / 2, 0.004, 0.012]} material={d.gasket}>
                <boxGeometry args={[len, 0.012, 0.02]} />
              </mesh>
            </group>
          ))}

          {/* washer nozzles */}
          {[-0.12, 0.12].map((x) => (
            <mesh key={x} position={[x, 0.004, 0.17]} material={d.steel}>
              <boxGeometry args={[0.02, 0.01, 0.014]} />
            </mesh>
          ))}

          {/* louvre vents */}
          {[-1, 1].map((s) => (
            <group key={s} position={[s * 0.5, 0, 0.5]}>
              <mesh position={[0, -0.002, 0.07]} material={d.gasket}>
                <boxGeometry args={[0.32, 0.006, 0.2]} />
              </mesh>
              {VENT_SLATS.map((i) => (
                <mesh
                  key={i}
                  position={[0, 0.006, i * 0.045]}
                  material={paintMat}
                >
                  <boxGeometry args={[0.3, 0.014, 0.018]} />
                </mesh>
              ))}
            </group>
          ))}

          {/* hood latch at the nose */}
          <mesh position={[0, 0.006, 1.2]} material={d.reflector}>
            <boxGeometry args={[0.09, 0.016, 0.05]} />
          </mesh>
          <mesh position={[0, 0.012, 1.215]} material={d.steel}>
            <boxGeometry args={[0.03, 0.012, 0.03]} />
          </mesh>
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
      {scorchMarks.map(({ x, z, size }) => (
        <mesh
          key={`${x}:${z}`}
          position={[x, hoodSurfaceY(z) + 0.055, z]}
          scale={[size, 0.018, size * 0.65]}
          visible={damage > 0.01}
          userData={{ [STATIC_BATCH_SKIP]: true }}
        >
          <sphereGeometry args={[1, 8, 6]} />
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
