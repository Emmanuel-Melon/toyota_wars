// packages/models/src/vehicle/components/pickup/pickup-cab.tsx
"use client";

import { useEffect, useMemo } from "react";
import type { PickupCabProps } from "../../types";
import { PICKUP, PICKUP_CUTAWAY } from "../../config/vehicle-visual.config";
import { createCabGeometry } from "../../geometry/pickup";
import { sliceGeometryBelowY } from "../../geometry/slice";
import { Box } from "../primitives";
import { PickupCabInterior } from "./pickup-cab-interior";
import { getPickupDetailMaterials } from "./pickup-detail-materials";

const { cutY, frontZ, rearZ } = PICKUP_CUTAWAY;
const railX = PICKUP.width / 2 - 0.04;
const railLen = frontZ - rearZ;
const railMidZ = (frontZ + rearZ) / 2;

const STEP_RIBS = Array.from({ length: 12 }, (_, i) => -0.5 + i * 0.115);
const STEP_BRACKETS = [-0.5, 0.1, 0.7] as const;

export function PickupCab({
  materials,
  doors,
  windows,
  extra,
  cutaway = true,
}: PickupCabProps) {
  const d = getPickupDetailMaterials();

  const cab = useMemo(() => {
    const full = createCabGeometry();
    if (!cutaway) return full;
    const cut = sliceGeometryBelowY(full, cutY);
    full.dispose();
    return cut;
  }, [cutaway]);

  useEffect(() => () => cab.dispose(), [cab]);

  return (
    <>
      <mesh geometry={cab} material={materials.paint} castShadow />
      {cutaway && <mesh geometry={cab} material={d.cabInner} />}

      {cutaway ? (
        <>
          {/* Cut-edge rails: gives the sliced shell visible thickness */}
          {[-1, 1].map((side) => (
            <group key={side}>
              <Box
                p={[side * railX, cutY + 0.012, railMidZ]}
                s={[0.06, 0.03, railLen]}
                m={materials.trim}
                shadow={false}
              />
              {/* rubber seal along the inner edge of the rail */}
              <Box
                p={[side * (railX - 0.035), cutY + 0.02, railMidZ]}
                s={[0.012, 0.016, railLen]}
                m={d.rubber}
                shadow={false}
              />
            </group>
          ))}
          <Box
            p={[0, cutY + 0.012, rearZ + 0.03]}
            s={[railX * 2, 0.03, 0.06]}
            m={materials.trim}
            shadow={false}
          />
          <PickupCabInterior materials={materials} />
        </>
      ) : (
        <>
          <Box p={[0, 1.17, -0.1]} s={[1.83, 0.36, 0.1]} m={materials.paint} />
          {windows}
        </>
      )}

      {doors}

      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Mirror: upper stalk, angled brace, housing, glass on the rear face */}
          <Box p={[side * 0.96, 1.02, 0.72]} s={[0.14, 0.035, 0.035]} m={materials.dark} />
          <mesh
            position={[side * 0.98, 0.95, 0.72]}
            rotation={[0, 0, side * 0.55]}
            material={materials.dark}
          >
            <boxGeometry args={[0.012, 0.17, 0.025]} />
          </mesh>
          <Box p={[side * 1.06, 1.04, 0.71]} s={[0.075, 0.18, 0.14]} m={materials.paint} />
          <Box
            p={[side * 1.06, 1.04, 0.71 - 0.073]}
            s={[0.066, 0.16, 0.008]}
            m={materials.glass}
            shadow={false}
          />
          <Box
            p={[side * 1.06, 1.04, 0.71 - 0.07]}
            s={[0.074, 0.17, 0.006]}
            m={d.gasket}
            shadow={false}
          />

          {/* Running board: base, ribbed rubber pad, brackets */}
          <Box p={[side * 0.955, 0.04, 0.1]} s={[0.07, 0.05, 1.5]} m={materials.dark} />
          <Box p={[side * 0.955, 0.071, 0.1]} s={[0.09, 0.012, 1.3]} m={d.rubber} shadow={false} />
          {STEP_RIBS.map((z) => (
            <Box
              key={z}
              p={[side * 0.955, 0.078, z + 0.0]}
              s={[0.09, 0.006, 0.025]}
              m={materials.dark}
              shadow={false}
            />
          ))}
          {STEP_BRACKETS.map((z) => (
            <Box
              key={z}
              p={[side * 0.9, -0.0, z]}
              s={[0.12, 0.05, 0.04]}
              m={d.steel}
              shadow={false}
            />
          ))}
        </group>
      ))}

      {/* Roof marker / visor bar: gone with the roof */}
      {!cutaway && (
        <>
          <Box p={[0, 1.58, 0.12]} s={[1.1, 0.07, 0.16]} m={materials.dark} />
          <Box p={[0, 1.58, 0.205]} s={[1.0, 0.04, 0.01]} m={materials.glass} shadow={false} />
        </>
      )}
      {extra}
    </>
  );
}

export const PICKUP_CAB_WIDTH = PICKUP.width;