// packages/models/src/vehicle/components/pickup/pickup-hull.tsx
"use client";

import { useMemo } from "react";
import { StaticBatch } from "../../../static-batch";
import type { PickupHullVisualProps } from "../../types";
import { PickupBed } from "./pickup-bed";
import { PickupCab } from "./pickup-cab";
import { PickupShell } from "./pickup-shell";
import { HoodPanelVisual } from "../parts/hood-panel";

export function PickupHullVisual({
  materials,
  doors,
  windows,
  hood,
  children,
  cutaway = true,
}: PickupHullVisualProps) {
  const batchKey = useMemo(
    () => ({ materials, cutaway }),
    [materials, cutaway],
  );

  return (
    <>
      <StaticBatch batchKey={batchKey}>
        <PickupCab
          materials={materials}
          doors={doors}
          windows={windows}
          cutaway={cutaway}
          batch={false}
        />
        <PickupShell materials={materials} batch={false}>
          <PickupBed materials={materials} batch={false} />
        </PickupShell>
      </StaticBatch>
      {hood ?? <HoodPanelVisual paintMat={materials.paint} />}
      {children}
    </>
  );
}
