// packages/models/src/vehicle/components/pickup/shell/chassis-and-tank.tsx
import type { PickupShellProps } from "../../../types";
import { Box } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_SHELL_CHASSIS } from "../pickup.config";

type PickupMaterials = PickupShellProps["materials"];

interface ChassisAndTankProps {
  materials: PickupMaterials;
  d: PickupDetailMaterials;
}

export function ChassisAndTank({ materials, d }: ChassisAndTankProps) {
  const { tankZ, tankStrapZs, shift, frameLength, crossmemberZs } =
    PICKUP_SHELL_CHASSIS;

  return (
    <>
      {/* Underbody: fuel tank with straps, frame rails, crossmembers */}
      <Box
        p={[0, 0.2, tankZ]}
        s={[1.4, 0.3, 1.7]}
        m={materials.dark}
        shadow={false}
      />
      {tankStrapZs.map((z) => (
        <Box
          key={z}
          p={[0, 0.2, z]}
          s={[1.43, 0.33, 0.035]}
          m={d.leaf}
          shadow={false}
        />
      ))}
      {/* Frame rails: longer by BED_EXTEND, extra length goes out the back */}
      {[-1, 1].map((side) => (
        <Box
          key={side}
          p={[side * 0.55, 0.06, -shift]}
          s={[0.1, 0.14, frameLength]}
          m={materials.dark}
          shadow={false}
        />
      ))}
      {crossmemberZs.map((z) => (
        <Box
          key={z}
          p={[0, 0.06, z]}
          s={[1.05, 0.1, 0.1]}
          m={materials.dark}
          shadow={false}
        />
      ))}
    </>
  );
}
