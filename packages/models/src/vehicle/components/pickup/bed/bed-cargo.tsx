// packages/models/src/vehicle/components/pickup/bed/bed-cargo.tsx
"use client";

import type { V3 } from "../../../types";
import { PICKUP } from "../../../config/vehicle-visual.config";
import { Box, Cyl } from "../../primitives";
import { PICKUP_BED, PICKUP_BED_CARGO } from "../pickup.config";
import type { PickupMaterials } from "./types";

interface BedCargoProps {
  materials: PickupMaterials;
}

interface BedCargoSectionProps {
  materials: PickupMaterials;
  /** world-Z of the bed bulkhead (front wall of the bed) */
  frontZ: number;
  /** world-Y of the top of the bed floor */
  floorTop: number;
}

function BedToolbox({ materials, frontZ, floorTop }: BedCargoSectionProps) {
  return (
    <>
      <Box
        p={[0, floorTop + 0.15, frontZ + 0.34]}
        s={[1.15, 0.3, 0.42]}
        m={materials.trim}
      />
      {/* Lid seam */}
      <Box
        p={[0, floorTop + 0.3, frontZ + 0.34]}
        s={[1.17, 0.02, 0.44]}
        m={materials.dark}
        shadow={false}
      />
      {/* Latch */}
      <Box
        p={[0, floorTop + 0.22, frontZ + 0.125]}
        s={[0.14, 0.05, 0.015]}
        m={materials.chrome}
        shadow={false}
      />
    </>
  );
}

function BedTarp({ materials, frontZ, floorTop }: BedCargoSectionProps) {
  const tarpZ = frontZ + 0.78;

  return (
    <>
      <Cyl
        p={[0.05, floorTop + 0.13, tarpZ]}
        r={0.13}
        len={0.9}
        m={materials.cabin}
        rot={[0, 0, Math.PI / 2]}
      />
      {[-0.25, 0.35].map((x) => (
        <Box
          key={x}
          p={[x, floorTop + 0.13, tarpZ]}
          s={[0.03, 0.27, 0.27]}
          m={materials.dark}
          shadow={false}
        />
      ))}
    </>
  );
}

interface BedCrateProps {
  materials: PickupMaterials;
  p: V3;
}

function BedCrate({ materials, p }: BedCrateProps) {
  const [x, y, z] = p;
  return (
    <>
      <Box p={[x, y, z]} s={[0.4, 0.24, 0.34]} m={materials.cabin} />
      {/* Vertical strap */}
      <Box p={[x, y, z]} s={[0.05, 0.25, 0.36]} m={materials.trim} />
      {/* Horizontal strap */}
      <Box
        p={[x, y, z]}
        s={[0.42, 0.25, 0.035]}
        m={materials.dark}
        shadow={false}
      />
    </>
  );
}

interface BedJerryCanProps {
  materials: PickupMaterials;
  x: number;
  z: number;
}

function BedJerryCan({ materials, x, z }: BedJerryCanProps) {
  return (
    <>
      <Box p={[x, 0.67, z]} s={[0.14, 0.34, 0.26]} m={materials.cabin} />
      <Box
        p={[x, 0.86, z]}
        s={[0.1, 0.05, 0.14]}
        m={materials.dark}
        shadow={false}
      />
      {/* Top carry handle */}
      <Box
        p={[x, 0.865, z - 0.05]}
        s={[0.06, 0.02, 0.06]}
        m={materials.dark}
        shadow={false}
      />
      <Cyl p={[x, 0.865, z + 0.09]} r={0.025} len={0.06} m={materials.dark} />
    </>
  );
}

interface BedRopeCoilProps {
  materials: PickupMaterials;
  x: number;
  z: number;
  floorTop: number;
}

function BedRopeCoil({ materials, x, z, floorTop }: BedRopeCoilProps) {
  return (
    <Cyl
      p={[x, floorTop + 0.025, z]}
      r={0.15}
      len={0.05}
      m={materials.trim}
    />
  );
}

export function BedCargo({ materials }: BedCargoProps) {
  const { canX, canZs, crateAZ, crateBZ } = PICKUP_BED_CARGO;
  const { centerZ, length } = PICKUP_BED;
  const frontZ = centerZ - length / 2;
  const floorTop = PICKUP.bedFloorY + 0.04;

  return (
    <>
      <BedToolbox materials={materials} frontZ={frontZ} floorTop={floorTop} />
      <BedTarp materials={materials} frontZ={frontZ} floorTop={floorTop} />

      <BedCrate materials={materials} p={[-0.45, 0.62, crateAZ]} />
      <BedCrate materials={materials} p={[0.1, 0.62, crateBZ]} />

      {/* Bedside box next to crate B */}
      <Box
        p={[0.55, 0.66, crateBZ]}
        s={[0.26, 0.32, 0.12]}
        m={materials.trim}
      />

      {canZs.map((z) => (
        <BedJerryCan key={z} materials={materials} x={canX} z={z} />
      ))}

      <BedRopeCoil
        materials={materials}
        x={0.52}
        z={canZs[0] + 0.05}
        floorTop={floorTop}
      />
    </>
  );
}