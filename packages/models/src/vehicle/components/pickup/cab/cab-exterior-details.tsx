// packages/models/src/vehicle/components/pickup/cab/cab-exterior-details.tsx
"use client";

import { Box, Cyl } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import type { PickupCabMaterials } from "./types";

interface CabExteriorDetailsProps {
  materials: PickupCabMaterials;
  d: PickupDetailMaterials;
}

export function CabExteriorDetails({ materials, d }: CabExteriorDetailsProps) {
  return (
    <>
      {/* Windshield wipers — parked across the cowl */}
      {[-1, 1].map((side) => (
        <group key={`wiper-${side}`}>
          {/* Pivot post */}
          <Cyl
            p={[side * 0.38, 0.862, 0.935]}
            r={0.014}
            len={0.04}
            m={d.steel}
            segments={8}
            shadow={false}
          />
          {/* Arm (short) */}
          <Box
            p={[side * 0.38, 0.872, 0.875]}
            s={[0.024, 0.010, 0.13]}
            m={materials.dark}
            r={[0.18, side * 0.30, 0]}
            shadow={false}
          />
          {/* Blade (longer, parallel to windshield bottom) */}
          <Box
            p={[side * 0.31, 0.888, 0.79]}
            s={[0.016, 0.010, 0.30]}
            m={materials.dark}
            r={[0.18, side * 0.52, 0]}
            shadow={false}
          />
        </group>
      ))}

      {/* Cowl vent slots at the base of the windshield */}
      {[-0.40, -0.24, -0.08, 0.08, 0.24, 0.40].map((x) => (
        <Box
          key={`vent-${x}`}
          p={[x, 0.868, 0.92]}
          s={[0.07, 0.010, 0.030]}
          m={materials.dark}
          shadow={false}
        />
      ))}
    </>
  );
}