// packages/models/src/vehicle/components/pickup/pickup-cab.tsx
"use client";

import { useEffect, useMemo } from "react";
import type { PickupCabProps } from "../../types";
import { createCabGeometry } from "../../geometry/pickup";
import { sliceGeometryBelowY } from "../../geometry/slice";
import { StaticBatch } from "../../../static-batch";
import { CabCutawayEdge } from "./cab/cab-cutaway-edge";
import { CabExteriorDetails } from "./cab/cab-exterior-details"; // NEW
import { CabFullRoofExtras } from "./cab/cab-full-roof-extras";
import { CabRunningBoards } from "./cab/cab-running-boards";
import { CabShell } from "./cab/cab-shell";
import { CabSideMirrors } from "./cab/cab-side-mirrors";
import { PickupCabInterior } from "./pickup-cab-interior";
import { getPickupDetailMaterials } from "./pickup-detail-materials";
import { PICKUP_CAB } from "./pickup.config";

export function PickupCab({
  materials,
  doors,
  windows,
  extra,
  cutaway = true,
}: PickupCabProps) {
  const d = getPickupDetailMaterials();
  const batchKey = useMemo(
    () => ({ materials, cutaway }),
    [materials, cutaway],
  );

  const cab = useMemo(() => {
    const full = createCabGeometry();
    if (!cutaway) return full;
    const cut = sliceGeometryBelowY(full, PICKUP_CAB.cutY);
    full.dispose();
    return cut;
  }, [cutaway]);

  useEffect(() => () => cab.dispose(), [cab]);

  return (
    <>
      <StaticBatch batchKey={batchKey}>
        <CabShell cab={cab} materials={materials} d={d} cutaway={cutaway} />

        {cutaway && (
          <>
            <CabCutawayEdge materials={materials} rubberMat={d.rubber} />
            <PickupCabInterior materials={materials} />
          </>
        )}

        <CabExteriorDetails materials={materials} d={d} /> {/* NEW */}
        <CabSideMirrors materials={materials} gasketMat={d.gasket} />
        <CabRunningBoards materials={materials} d={d} />
      </StaticBatch>

      {!cutaway && (
        <CabFullRoofExtras materials={materials} windows={windows} />
      )}
      {doors}
      {extra}
    </>
  );
}

export const PICKUP_CAB_WIDTH = PICKUP_CAB.width;