"use client";

import { Box } from "../../primitives";
import { PICKUP_CAB } from "../pickup.config";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import type { PickupCabMaterials } from "./types";

interface CabRunningBoardsProps {
  materials: PickupCabMaterials;
  d: PickupDetailMaterials;
}

export function CabRunningBoards({ materials, d }: CabRunningBoardsProps) {
  const { stepRibs, stepBrackets } = PICKUP_CAB;

  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Running board: base, ribbed rubber pad, brackets */}
          <Box
            p={[side * 0.955, 0.04, 0.1]}
            s={[0.07, 0.05, 1.5]}
            m={materials.dark}
          />
          <Box
            p={[side * 0.955, 0.071, 0.1]}
            s={[0.09, 0.012, 1.3]}
            m={d.rubber}
            shadow={false}
          />
          {stepRibs.map((z) => (
            <Box
              key={z}
              p={[side * 0.955, 0.078, z + 0.0]}
              s={[0.09, 0.006, 0.025]}
              m={materials.dark}
              shadow={false}
            />
          ))}
          {stepBrackets.map((z) => (
            <Box
              key={z}
              p={[side * 0.9, -0.0, z]}
              s={[0.12, 0.05, 0.04]}
              m={d.steel}
              shadow={false}
            />
          ))}
        </group>
      ))}
    </>
  );
}
