"use client";

import type { Material } from "three";
import { Box } from "../../primitives";
import { PICKUP_CAB } from "../pickup.config";
import type { PickupCabMaterials } from "./types";

interface CabCutawayEdgeProps {
  materials: PickupCabMaterials;
  rubberMat: Material;
}

export function CabCutawayEdge({ materials, rubberMat }: CabCutawayEdgeProps) {
  const { cutY, rearZ, railX, railLen, railMidZ } = PICKUP_CAB;

  return (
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
            m={rubberMat}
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
    </>
  );
}
