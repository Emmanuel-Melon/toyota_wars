// packages/models/src/vehicle/components/pickup/pickup-bed.tsx
"use client";

import { StaticBatch } from "../../../static-batch";
import type { PickupBedProps } from "../../types";
import { BedEnclosure } from "./bed/bed-enclosure";
import { RollHoops } from "./bed/roll-hoops";
import { BedCargo } from "./bed/bed-cargo";
import { RearBumperAssembly } from "./bed/rear-bumper-assembly";
import { TailgateAssembly } from "./bed/tailgate-assembly";

export function PickupBed({ materials }: PickupBedProps) {
  return (
    <StaticBatch batchKey={materials}>
      <BedEnclosure materials={materials} />
      <TailgateAssembly materials={materials} />
      <RearBumperAssembly materials={materials} />
      <BedCargo materials={materials} />
      <RollHoops darkMat={materials.dark} />
    </StaticBatch>
  );
}