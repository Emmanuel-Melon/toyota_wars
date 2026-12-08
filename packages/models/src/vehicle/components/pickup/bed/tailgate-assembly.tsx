"use client";

import { PICKUP } from "../../../config/vehicle-visual.config";
import { Box } from "../../primitives";
import { PICKUP_BED } from "../pickup.config";
import type { PickupMaterials } from "./types";

interface TailgateAssemblyProps {
  materials: PickupMaterials;
}

export function TailgateAssembly({ materials }: TailgateAssemblyProps) {
  const { width } = PICKUP_BED;

  return (
    <>
      {/* Tailgate: panel, stamped ribs, chrome handle */}
      <Box
        p={[0, 0.72, PICKUP.rearZ + 0.04]}
        s={[width - 0.14, 0.46, 0.06]}
        m={materials.paint}
      />
      {[0.6, 0.86].map((y) => (
        <Box
          key={y}
          p={[0, y, PICKUP.rearZ + 0.005]}
          s={[width - 0.34, 0.02, 0.012]}
          m={materials.dark}
          shadow={false}
        />
      ))}
      <Box
        p={[0, 0.78, PICKUP.rearZ + 0.005]}
        s={[0.25, 0.05, 0.03]}
        m={materials.chrome}
        shadow={false}
      />

      {/* Taillights with bezels */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box
            p={[side * 0.88, 0.8, PICKUP.rearZ]}
            s={[0.1, 0.24, 0.03]}
            m={materials.dark}
            shadow={false}
          />
          <Box
            p={[side * 0.88, 0.8, PICKUP.rearZ - 0.015]}
            s={[0.08, 0.2, 0.04]}
            m={materials.taillight}
            shadow={false}
          />
        </group>
      ))}
    </>
  );
}
