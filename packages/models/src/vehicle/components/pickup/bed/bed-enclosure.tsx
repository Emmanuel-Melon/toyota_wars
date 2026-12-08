"use client";

import { useEffect, useMemo } from "react";
import { PICKUP } from "../../../config/vehicle-visual.config";
import { createBedSideGeometry } from "../../../geometry/pickup";
import { Box } from "../../primitives";
import { PICKUP_BED } from "../pickup.config";
import type { PickupMaterials } from "./types";

interface BedEnclosureProps {
  materials: PickupMaterials;
}

export function BedEnclosure({ materials }: BedEnclosureProps) {
  const bedSide = useMemo(createBedSideGeometry, []);
  const { width, centerZ, length, floorRibsX } = PICKUP_BED;

  useEffect(() => {
    return () => {
      bedSide.dispose();
    };
  }, [bedSide]);

  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side}>
          <mesh
            geometry={bedSide}
            material={materials.paint}
            position={[side * (width / 2 - 0.035), 0, 0]}
            castShadow
          />
          {/* Bed rail cap trim */}
          <Box
            p={[side * (width / 2 - 0.035), 1.03, centerZ]}
            s={[0.09, 0.025, length + 0.06]}
            m={materials.trim}
            shadow={false}
          />
        </group>
      ))}

      {/* Floor with raised ribs */}
      <Box
        p={[0, PICKUP.bedFloorY - 0.04, centerZ]}
        s={[width - 0.12, 0.08, length]}
        m={materials.dark}
      />
      {floorRibsX.map((x) => (
        <Box
          key={x}
          p={[x, PICKUP.bedFloorY + 0.006, centerZ]}
          s={[0.04, 0.012, length - 0.2]}
          m={materials.trim}
          shadow={false}
        />
      ))}
    </>
  );
}
