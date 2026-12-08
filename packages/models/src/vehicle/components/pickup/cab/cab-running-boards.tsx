// packages/models/src/vehicle/components/pickup/cab/cab-running-boards.tsx
"use client";

import { Bolt, Box } from "../../primitives";
import { PICKUP_CAB } from "../pickup.config";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import type { PickupCabMaterials } from "./types";

interface CabRunningBoardsProps {
  materials: PickupCabMaterials;
  d: PickupDetailMaterials;
}

export function CabRunningBoards({ materials, d }: CabRunningBoardsProps) {
  const { stepRibs, stepBrackets } = PICKUP_CAB;
  const boardLen = 1.5;

  return (
    <>
      {[-1, 1].map((side) => (
        <group key={side}>
          {/* Main board base */}
          <Box
            p={[side * 0.955, 0.04, 0.1]}
            s={[0.07, 0.05, boardLen]}
            m={materials.dark}
          />
          {/* Angled end caps — taper the ends like a real stamped board */}
          <Box
            p={[side * 0.955, 0.048, 0.1 - boardLen / 2 + 0.03]}
            s={[0.07, 0.035, 0.06]}
            m={materials.dark}
            r={[0.18, 0, 0]}
          />
          <Box
            p={[side * 0.955, 0.048, 0.1 + boardLen / 2 - 0.03]}
            s={[0.07, 0.035, 0.06]}
            m={materials.dark}
            r={[-0.18, 0, 0]}
          />

          {/* Ribbed rubber pad */}
          <Box
            p={[side * 0.955, 0.071, 0.1]}
            s={[0.09, 0.012, 1.3]}
            m={d.rubber}
            shadow={false}
          />
          {stepRibs.map((z) => (
            <Box
              key={z}
              p={[side * 0.955, 0.078, z]}
              s={[0.09, 0.006, 0.025]}
              m={materials.dark}
              shadow={false}
            />
          ))}

          {/* Brackets with hex-bolt heads */}
          {stepBrackets.map((z) => (
            <group key={`b-${z}`}>
              <Box
                p={[side * 0.9, 0.0, z]}
                s={[0.12, 0.05, 0.04]}
                m={d.steel}
                shadow={false}
              />
              <Bolt
                p={[side * 0.955, 0.068, z - 0.06]}
                m={d.steel}
                r={0.01}
                h={0.008}
              />
              <Bolt
                p={[side * 0.955, 0.068, z + 0.06]}
                m={d.steel}
                r={0.01}
                h={0.008}
              />
            </group>
          ))}
        </group>
      ))}
    </>
  );
}