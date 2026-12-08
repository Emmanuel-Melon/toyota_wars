// packages/models/src/vehicle/components/pickup/pickup-bed.tsx
"use client";

import { useEffect, useMemo } from "react";
import { MeshStandardMaterial } from "three";
import type { PickupBedProps } from "../../types";
import { createBedSideGeometry } from "../../geometry/pickup";
import { BedEnclosure } from "./bed/bed-enclosure";
import { RollHoops } from "./bed/roll-hoops";
import { BedCargo } from "./bed/bed-cargo";
import { RearBumperAssembly } from "./bed/rear-bumper-assembly";
import { TailgateAssembly } from "./bed/tailgate-assembly";

export function PickupBed({ materials }: PickupBedProps) {
  const bedSide = useMemo(createBedSideGeometry, []);
  const plateMat = useMemo(
    () => new MeshStandardMaterial({ color: "#bdb9a8", roughness: 0.6 }),
    [],
  );

  useEffect(() => {
    return () => {
      bedSide.dispose();
      plateMat.dispose();
    };
  }, [bedSide, plateMat]);

  return (
    <>
      <BedEnclosure materials={materials} />
      <TailgateAssembly materials={materials} />
      <RearBumperAssembly materials={materials} />
      <BedCargo materials={materials} />
      <RollHoops darkMat={materials.dark} />
    </>
  );
}
