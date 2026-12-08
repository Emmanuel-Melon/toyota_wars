"use client";

import { useEffect, useMemo } from "react";
import { MeshStandardMaterial } from "three";
import { PICKUP } from "../../../config/vehicle-visual.config";
import { Box } from "../../primitives";
import { PICKUP_BED } from "../pickup.config";
import type { PickupMaterials } from "./types";

interface RearBumperAssemblyProps {
  materials: PickupMaterials;
}

export function RearBumperAssembly({ materials }: RearBumperAssemblyProps) {
  const { width } = PICKUP_BED;
  const plateMat = useMemo(
    () => new MeshStandardMaterial({ color: "#bdb9a8", roughness: 0.6 }),
    [],
  );

  useEffect(() => {
    return () => {
      plateMat.dispose();
    };
  }, [plateMat]);

  return (
    <>
      {/* Rear bumper, step pad, plate, tow hooks */}
      <Box
        p={[0, 0.06, PICKUP.rearZ - 0.12]}
        s={[width, 0.18, 0.2]}
        m={materials.trim}
      />
      <Box
        p={[0, 0.155, PICKUP.rearZ - 0.13]}
        s={[0.56, 0.015, 0.12]}
        m={materials.dark}
        shadow={false}
      />
      <Box
        p={[0, 0.06, PICKUP.rearZ - 0.225]}
        s={[0.3, 0.11, 0.01]}
        m={plateMat}
        shadow={false}
      />
      {[-1, 1].map((side) => (
        <Box
          key={side}
          p={[side * 0.7, 0, PICKUP.rearZ - 0.26]}
          s={[0.06, 0.05, 0.08]}
          m={materials.dark}
        />
      ))}
    </>
  );
}
