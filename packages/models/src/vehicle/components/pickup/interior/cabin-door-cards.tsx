"use client";

import type { Material } from "three";
import { Box } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_CAB_INTERIOR } from "../pickup.config";

interface CabinDoorCardsProps {
  d: PickupDetailMaterials;
  darkMat: Material;
}

export function CabinDoorCards({ d, darkMat }: CabinDoorCardsProps) {
  const { doorCardX } = PICKUP_CAB_INTERIOR;

  return (
    <>
      {/* Door cards with armrests and pulls */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box
            p={[s * doorCardX, 0.6, -0.05]}
            s={[0.04, 0.42, 0.95]}
            m={d.vinyl}
            shadow={false}
          />
          <Box
            p={[s * (doorCardX - 0.04), 0.72, -0.05]}
            s={[0.06, 0.04, 0.34]}
            m={d.seatBolster}
            shadow={false}
          />
          <Box
            p={[s * (doorCardX - 0.035), 0.62, 0.2]}
            s={[0.04, 0.05, 0.18]}
            m={darkMat}
            shadow={false}
          />
        </group>
      ))}
    </>
  );
}
