"use client";

import { Box, Cyl } from "../../primitives";
import { PICKUP_BED_CARGO } from "../pickup.config";
import type { PickupMaterials } from "./types";

interface BedCargoProps {
  materials: PickupMaterials;
}

export function BedCargo({ materials }: BedCargoProps) {
  const { canX, canZs, crateAZ, crateBZ } = PICKUP_BED_CARGO;

  return (
    <>
      {/* Crates with cross-straps */}
      <Box
        p={[-0.45, 0.62, crateAZ]}
        s={[0.4, 0.24, 0.34]}
        m={materials.cabin}
      />
      <Box p={[0.1, 0.62, crateBZ]} s={[0.4, 0.24, 0.34]} m={materials.cabin} />
      <Box
        p={[0.55, 0.66, crateBZ]}
        s={[0.26, 0.32, 0.12]}
        m={materials.trim}
      />
      <Box
        p={[-0.45, 0.62, crateAZ]}
        s={[0.05, 0.25, 0.36]}
        m={materials.trim}
      />
      <Box
        p={[-0.45, 0.62, crateAZ]}
        s={[0.42, 0.25, 0.035]}
        m={materials.dark}
        shadow={false}
      />
      <Box p={[0.1, 0.62, crateBZ]} s={[0.05, 0.25, 0.36]} m={materials.trim} />
      <Box
        p={[0.1, 0.62, crateBZ]}
        s={[0.42, 0.25, 0.035]}
        m={materials.dark}
        shadow={false}
      />

      {/* Jerry cans against the left wall */}
      {canZs.map((z) => (
        <group key={z}>
          <Box p={[canX, 0.67, z]} s={[0.14, 0.34, 0.26]} m={materials.cabin} />
          <Box
            p={[canX, 0.86, z]}
            s={[0.1, 0.05, 0.14]}
            m={materials.dark}
            shadow={false}
          />
          {/* Top carry handle */}
          <Box
            p={[canX, 0.865, z - 0.05]}
            s={[0.06, 0.02, 0.06]}
            m={materials.dark}
            shadow={false}
          />
          <Cyl
            p={[canX, 0.865, z + 0.09]}
            r={0.025}
            len={0.06}
            m={materials.dark}
          />
        </group>
      ))}
    </>
  );
}
