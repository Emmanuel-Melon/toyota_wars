"use client";

import type { PickupCabProps } from "../../../types";
import { Box } from "../../primitives";
import type { PickupCabMaterials } from "./types";

interface CabFullRoofExtrasProps {
  materials: PickupCabMaterials;
  windows?: PickupCabProps["windows"];
}

export function CabFullRoofExtras({
  materials,
  windows,
}: CabFullRoofExtrasProps) {
  return (
    <>
      <Box p={[0, 1.17, -0.1]} s={[1.83, 0.36, 0.1]} m={materials.paint} />
      {windows}

      {/* Roof marker / visor bar: gone with the roof */}
      <Box p={[0, 1.58, 0.12]} s={[1.1, 0.07, 0.16]} m={materials.dark} />
      <Box
        p={[0, 1.58, 0.205]}
        s={[1.0, 0.04, 0.01]}
        m={materials.glass}
        shadow={false}
      />
    </>
  );
}
