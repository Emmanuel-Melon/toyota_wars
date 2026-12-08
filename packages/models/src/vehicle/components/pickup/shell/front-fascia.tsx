// packages/models/src/vehicle/components/pickup/shell/front-fascia.tsx
import type { PickupShellProps } from "../../../types";
import { Box, Cyl } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_SHELL_FRONT } from "../pickup.config";

type PickupMaterials = PickupShellProps["materials"];

interface FrontFasciaProps {
  materials: PickupMaterials;
  d: PickupDetailMaterials;
}

export function FrontFascia({ materials, d }: FrontFasciaProps) {
  const { width, frontZ, grilleSlats, halfTurn } = PICKUP_SHELL_FRONT;

  return (
    <>
      {/* Grille: dark surround, vertical slats, chrome bar and badge */}
      <Box
        p={[0, 0.34, frontZ + 0.015]}
        s={[1.0, 0.2, 0.03]}
        m={materials.dark}
      />
      {grilleSlats.map((x) => (
        <Box
          key={x}
          p={[x, 0.34, frontZ + 0.028]}
          s={[0.022, 0.17, 0.02]}
          m={materials.trim}
          shadow={false}
        />
      ))}
      <Box
        p={[0, 0.34, frontZ + 0.035]}
        s={[1.1, 0.03, 0.02]}
        m={materials.chrome}
      />
      <Cyl
        p={[0, 0.34, frontZ + 0.048]}
        r={0.04}
        len={0.012}
        m={materials.chrome}
        rot={[halfTurn, 0, 0]}
      />

      {/* Round headlights: housing, chrome ring, lens, reflector */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Cyl
            p={[side * 0.66, 0.45, frontZ + 0.012]}
            r={0.118}
            len={0.035}
            m={materials.dark}
            rot={[halfTurn, 0, 0]}
          />
          <Cyl
            p={[side * 0.66, 0.45, frontZ + 0.03]}
            r={0.09}
            len={0.03}
            m={d.reflector}
            rot={[halfTurn, 0, 0]}
          />
          <Cyl
            p={[side * 0.66, 0.45, frontZ + 0.042]}
            r={0.085}
            len={0.02}
            m={materials.headlight}
            rot={[halfTurn, 0, 0]}
          />
          <mesh
            position={[side * 0.66, 0.45, frontZ + 0.036]}
            material={materials.chrome}
          >
            <torusGeometry args={[0.097, 0.012, 8, 28]} />
          </mesh>
        </group>
      ))}

      {/* Front bumper with end caps */}
      <Box
        p={[0, 0.06, frontZ + 0.12]}
        s={[width + 0.06, 0.2, 0.2]}
        m={materials.trim}
      />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box
            p={[side * (width / 2 + 0.01), 0.06, frontZ + 0.12]}
            s={[0.06, 0.22, 0.22]}
            m={materials.dark}
            shadow={false}
          />
          {/* indicator in the bumper ends */}
          <Box
            p={[side * (width / 2 - 0.12), 0.09, frontZ + 0.222]}
            s={[0.12, 0.06, 0.012]}
            m={d.amber}
            shadow={false}
          />
          {/* fog light */}
          <Cyl
            p={[side * 0.4, 0.02, frontZ + 0.226]}
            r={0.045}
            len={0.014}
            m={d.reflector}
            rot={[halfTurn, 0, 0]}
          />
          {/* tow hook */}
          <mesh
            position={[side * 0.52, -0.02, frontZ + 0.236]}
            material={d.steel}
          >
            <torusGeometry args={[0.032, 0.009, 6, 14]} />
          </mesh>
        </group>
      ))}
      <Box
        p={[0, -0.045, frontZ + 0.13]}
        s={[0.96, 0.025, 0.16]}
        m={materials.dark}
        shadow={false}
      />

      {/* License plate with frame, recessed bumper step above it */}
      <Box
        p={[0, 0.08, frontZ + 0.222]}
        s={[0.38, 0.19, 0.01]}
        m={materials.dark}
        shadow={false}
      />
      <Box
        p={[0, 0.08, frontZ + 0.229]}
        s={[0.34, 0.15, 0.006]}
        m={d.plate}
        shadow={false}
      />
      <Box
        p={[0, 0.172, frontZ + 0.12]}
        s={[0.9, 0.012, 0.18]}
        m={d.rubber}
        shadow={false}
      />
    </>
  );
}
