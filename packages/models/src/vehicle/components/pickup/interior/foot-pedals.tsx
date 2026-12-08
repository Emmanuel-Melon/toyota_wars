"use client";

import { Box } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_CAB_INTERIOR } from "../pickup.config";

interface FootPedalsProps {
  d: PickupDetailMaterials;
}

export function FootPedals({ d }: FootPedalsProps) {
  const { driverX, frontZ } = PICKUP_CAB_INTERIOR;

  return (
    <>
      {/* Pedals and footrest */}
      {[-0.07, 0, 0.07].map((dx) => (
        <Box
          key={dx}
          p={[driverX + dx, 0.42, frontZ - 0.26]}
          s={[dx === 0 ? 0.05 : 0.04, 0.09, 0.012]}
          m={d.steel}
          shadow={false}
        />
      ))}
    </>
  );
}
