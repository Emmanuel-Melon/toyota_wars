"use client";

import type { Material } from "three";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_CAB_INTERIOR } from "../pickup.config";
import { Box } from "../../primitives";

interface CabinFloorProps {
  d: PickupDetailMaterials;
  darkMat: Material;
}

export function CabinFloor({ d, darkMat }: CabinFloorProps) {
  const { seatX, dashZ } = PICKUP_CAB_INTERIOR;

  return (
    <>
      {/* Floor, tunnel, rubber mats */}
      <Box p={[0, 0.3, -0.3]} s={[1.7, 0.04, 1.9]} m={darkMat} shadow={false} />
      <Box
        p={[0, 0.36, -0.2]}
        s={[0.22, 0.1, 1.2]}
        m={darkMat}
        shadow={false}
      />
      {seatX.map((x) => (
        <Box
          key={x}
          p={[x, 0.325, dashZ - 0.5]}
          s={[0.46, 0.01, 0.5]}
          m={d.rubber}
          shadow={false}
        />
      ))}
    </>
  );
}
