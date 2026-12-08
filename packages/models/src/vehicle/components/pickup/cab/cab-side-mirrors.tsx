// packages/models/src/vehicle/components/pickup/cab/cab-side-mirrors.tsx
"use client";

import type { Material } from "three";
import { Box, Sphere } from "../../primitives";
import type { PickupCabMaterials } from "./types";

interface CabSideMirrorsProps {
  materials: PickupCabMaterials;
  gasketMat: Material;
}

export function CabSideMirrors({ materials, gasketMat }: CabSideMirrorsProps) {
  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Pivot knuckle on the door */}
          <Sphere p={[side * 0.94, 1.05, 0.72]} r={0.035} m={materials.dark} />

          {/* Upper arm (horizontal) */}
          <Box
            p={[side * 1.0, 1.055, 0.72]}
            s={[0.14, 0.03, 0.03]}
            m={materials.dark}
          />
          {/* Lower arm (angled brace, real tow-mirror look) */}
          <Box
            p={[side * 1.0, 0.975, 0.72]}
            s={[0.14, 0.025, 0.025]}
            m={materials.dark}
            r={[0, 0, side * 0.32]}
          />

          {/* Housing: main body + slim tapered rear edge */}
          <Box
            p={[side * 1.095, 1.02, 0.71]}
            s={[0.085, 0.22, 0.16]}
            m={materials.paint}
          />
          <Box
            p={[side * 1.095, 1.02, 0.62]}
            s={[0.075, 0.20, 0.02]}
            m={materials.paint}
          />

          {/* Main mirror glass (faces rearward, -z) */}
          <Box
            p={[side * 1.09, 1.02, 0.71 - 0.0815]}
            s={[0.072, 0.19, 0.006]}
            m={materials.glass}
            shadow={false}
          />
          {/* Rubber gasket around glass */}
          <Box
            p={[side * 1.09, 1.02, 0.71 - 0.0785]}
            s={[0.079, 0.198, 0.004]}
            m={gasketMat}
            shadow={false}
          />

          {/* Lower convex / spot mirror */}
          <Box
            p={[side * 1.085, 0.935, 0.71 - 0.0815]}
            s={[0.06, 0.05, 0.005]}
            m={materials.glass}
            shadow={false}
          />
          <Box
            p={[side * 1.085, 0.935, 0.71 - 0.079]}
            s={[0.066, 0.056, 0.003]}
            m={gasketMat}
            shadow={false}
          />

          {/* LED turn-signal strip on the front face (+z) */}
          <Box
            p={[side * 1.095, 1.10, 0.71 + 0.0815]}
            s={[0.062, 0.014, 0.006]}
            m={materials.glass}
            shadow={false}
          />

          {/* Puddle light under housing */}
          <Box
            p={[side * 1.095, 0.905, 0.71]}
            s={[0.03, 0.008, 0.03]}
            m={materials.glass}
            shadow={false}
          />
        </group>
      ))}
    </>
  );
}