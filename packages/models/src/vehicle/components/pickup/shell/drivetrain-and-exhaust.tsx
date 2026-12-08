// packages/models/src/vehicle/components/pickup/shell/drivetrain-and-exhaust.tsx
import type { Material } from "three";
import { Cyl } from "../../primitives";
import { PICKUP_SHELL_CHASSIS } from "../pickup.config";

interface DrivetrainAndExhaustProps {
  darkMat: Material;
  exhaustMat: Material;
}

export function DrivetrainAndExhaust({
  darkMat,
  exhaustMat,
}: DrivetrainAndExhaustProps) {
  const { exhaustPipeZ, exhaustPipeLen, mufflerZ, halfTurn } =
    PICKUP_SHELL_CHASSIS;

  return (
    <>
      {/* Driveshaft */}
      <Cyl
        p={[0.42, 0, -1.6]}
        r={0.04}
        len={2.1}
        m={darkMat}
        rot={[halfTurn, 0, 0]}
      />

      {/* Exhaust: pipe grows with the bed, muffler sits at the new rear */}
      <Cyl
        p={[-0.42, 0, exhaustPipeZ]}
        r={0.03}
        len={exhaustPipeLen}
        m={exhaustMat}
        rot={[halfTurn, 0, 0]}
      />
      <Cyl
        p={[-0.42, 0.01, mufflerZ]}
        r={0.085}
        len={0.55}
        m={exhaustMat}
        rot={[halfTurn, 0, 0]}
      />
    </>
  );
}
