"use client";

import type { Material } from "three";
import { Box } from "../../primitives";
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
          {/* Mirror: upper stalk, angled brace, housing, glass on the rear face */}
          <Box
            p={[side * 0.96, 1.02, 0.72]}
            s={[0.14, 0.035, 0.035]}
            m={materials.dark}
          />
          <mesh
            position={[side * 0.98, 0.95, 0.72]}
            rotation={[0, 0, side * 0.55]}
            material={materials.dark}
          >
            <boxGeometry args={[0.012, 0.17, 0.025]} />
          </mesh>
          <Box
            p={[side * 1.06, 1.04, 0.71]}
            s={[0.075, 0.18, 0.14]}
            m={materials.paint}
          />
          <Box
            p={[side * 1.06, 1.04, 0.71 - 0.073]}
            s={[0.066, 0.16, 0.008]}
            m={materials.glass}
            shadow={false}
          />
          <Box
            p={[side * 1.06, 1.04, 0.71 - 0.07]}
            s={[0.074, 0.17, 0.006]}
            m={gasketMat}
            shadow={false}
          />
        </group>
      ))}
    </>
  );
}
