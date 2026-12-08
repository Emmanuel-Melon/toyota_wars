// packages/models/src/vehicle/components/pickup/shell/axles-and-suspension.tsx
import type { PickupShellProps } from "../../../types";
import { Box, Cyl } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_SHELL_CHASSIS } from "../pickup.config";

type PickupMaterials = PickupShellProps["materials"];

interface AxlesAndSuspensionProps {
  materials: PickupMaterials;
  d: PickupDetailMaterials;
}

export function AxlesAndSuspension({ materials, d }: AxlesAndSuspensionProps) {
  const {
    width,
    archCy,
    axles,
    frontAxleZ,
    rearAxleZ,
    leafSpringLengths,
    halfTurn,
  } = PICKUP_SHELL_CHASSIS;

  return (
    <>
      {/* Axles, differential housings and covers */}
      {axles.map((z) => (
        <group key={z}>
          <Box
            p={[0, archCy, z]}
            s={[width - 0.15, 0.09, 0.09]}
            m={materials.dark}
            shadow={false}
          />
          <mesh position={[0, archCy, z]} material={materials.dark}>
            <sphereGeometry args={[0.13, 12, 8]} />
          </mesh>
          <Cyl
            p={[0, archCy, z + 0.11]}
            r={0.075}
            len={0.04}
            m={d.steel}
            rot={[halfTurn, 0, 0]}
          />
          {/* shocks */}
          {[-1, 1].map((side) => (
            <Cyl
              key={side}
              p={[side * 0.62, archCy + 0.14, z + 0.14]}
              r={0.018}
              len={0.3}
              m={d.steel}
            />
          ))}
        </group>
      ))}

      {/* Front coil springs */}
      {[-1, 1].map((side) => (
        <Cyl
          key={side}
          p={[side * 0.5, archCy + 0.13, frontAxleZ]}
          r={0.055}
          len={0.22}
          m={d.leaf}
        />
      ))}

      {/* Rear leaf spring stacks */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {leafSpringLengths.map((len, i) => (
            <Box
              key={len}
              p={[side * 0.55, archCy + 0.1 - i * 0.045, rearAxleZ]}
              s={[0.07, 0.035, len]}
              m={d.leaf}
              shadow={false}
            />
          ))}
        </group>
      ))}
    </>
  );
}
