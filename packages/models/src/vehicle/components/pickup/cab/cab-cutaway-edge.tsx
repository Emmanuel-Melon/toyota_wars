// packages/models/src/vehicle/components/pickup/cab/cab-cutaway-edge.tsx
"use client";

import type { Material } from "three";
import { Bolt, Box } from "../../primitives";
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
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box
            p={[side * railX, cutY + 0.012, railMidZ]}
            s={[0.06, 0.03, railLen]}
            m={materials.trim}
            shadow={false}
          />
          <Box
            p={[side * (railX - 0.035), cutY + 0.02, railMidZ]}
            s={[0.012, 0.016, railLen]}
            m={rubberMat}
            shadow={false}
          />
          {/* Corner bolts where the rail meets the rear wall */}
          <Bolt
            p={[side * railX, cutY + 0.03, rearZ + 0.09]}
            m={materials.trim}
            r={0.012}
            h={0.012}
          />
          {/* Mid-rail bolts */}
          <Bolt
            p={[side * railX, cutY + 0.03, railMidZ + railLen * 0.28]}
            m={materials.trim}
            r={0.009}
            h={0.008}
          />
          <Bolt
            p={[side * railX, cutY + 0.03, railMidZ - railLen * 0.28]}
            m={materials.trim}
            r={0.009}
            h={0.008}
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