// packages/models/src/vehicle/components/pickup/bed/roll-hoops.tsx
"use client";

import type { Material } from "three";
import { Box, Cyl } from "../../primitives";

const HOOP_X = 0.78;
const HOOP_Z = -1.02;
const HOOP_BASE_Y = 0.5;

interface RollHoopsProps {
  darkMat: Material;
}

export function RollHoops({ darkMat }: RollHoopsProps) {
  return (
    <>
      {/* Roll hoops (behind the cab, so they don't move) */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Cyl
            p={[side * HOOP_X, 1.05, HOOP_Z]}
            r={0.03}
            len={1.1}
            m={darkMat}
          />
          {/* Mounting base plate + bolt */}
          <Box
            p={[side * HOOP_X, HOOP_BASE_Y, HOOP_Z]}
            s={[0.14, 0.02, 0.14]}
            m={darkMat}
          />
          <Cyl
            p={[side * HOOP_X, HOOP_BASE_Y + 0.012, HOOP_Z]}
            r={0.018}
            len={0.014}
            m={darkMat}
          />
        </group>
      ))}
      <Cyl
        p={[0, 1.6, HOOP_Z]}
        r={0.03}
        len={1.56}
        m={darkMat}
        rot={[0, 0, Math.PI / 2]}
      />
    </>
  );
}