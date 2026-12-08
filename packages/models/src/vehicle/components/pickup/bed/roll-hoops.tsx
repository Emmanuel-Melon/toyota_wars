"use client";

import type { Material } from "three";
import { Cyl } from "../../primitives";

interface RollHoopsProps {
  darkMat: Material;
}

export function RollHoops({ darkMat }: RollHoopsProps) {
  return (
    <>
      {/* Roll hoops (behind the cab, so they don't move) */}
      {[-1, 1].map((side) => (
        <Cyl
          key={side}
          p={[side * 0.78, 1.05, -1.02]}
          r={0.03}
          len={1.1}
          m={darkMat}
        />
      ))}
      <Cyl
        p={[0, 1.6, -1.02]}
        r={0.03}
        len={1.56}
        m={darkMat}
        rot={[0, 0, Math.PI / 2]}
      />
    </>
  );
}
