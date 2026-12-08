// packages/models/src/vehicle/components/pickup/shell/bull-bar.tsx
import type { Material } from "three";
import { Cyl } from "../../primitives";
import { PICKUP_SHELL_FRONT } from "../pickup.config";

interface BullBarProps {
  darkMat: Material;
  steelMat: Material;
}

export function BullBar({ darkMat, steelMat }: BullBarProps) {
  const { frontZ, halfTurn } = PICKUP_SHELL_FRONT;

  return (
    <group>
      {[-1, 1].map((side) => (
        <Cyl
          key={side}
          p={[side * 0.38, 0.4, frontZ + 0.2]}
          r={0.022}
          len={0.5}
          m={darkMat}
        />
      ))}
      <Cyl
        p={[0, 0.65, frontZ + 0.2]}
        r={0.02}
        len={0.76}
        m={darkMat}
        rot={[0, 0, halfTurn]}
      />
      <Cyl
        p={[0, 0.34, frontZ + 0.2]}
        r={0.016}
        len={0.76}
        m={darkMat}
        rot={[0, 0, halfTurn]}
      />
      {[-1, 1].map((side) => (
        <Cyl
          key={side}
          p={[side * 0.38, 0.19, frontZ + 0.2]}
          r={0.026}
          len={0.06}
          m={steelMat}
        />
      ))}
    </group>
  );
}
