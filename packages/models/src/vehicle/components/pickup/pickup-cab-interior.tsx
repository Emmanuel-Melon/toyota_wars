// packages/models/src/vehicle/components/pickup/pickup-cab-interior.tsx
"use client";

import { useMemo } from "react";
import type { PickupCabProps } from "../../types";
import { randomKadamolStyle } from "../../../soldier/parts/head.extras";
import { getPickupDetailMaterials } from "./pickup-detail-materials";
import { PICKUP_CAB_INTERIOR } from "./pickup.config";
import { CabinDoorCards } from "./interior/cabin-door-cards";
import { CabinFloor } from "./interior/cabin-floor";
import { CabinSeating } from "./interior/cabin-seating";
import { Dashboard } from "./interior/dashboard";
import { FloorControls } from "./interior/floor-controls";
import { FootPedals } from "./interior/foot-pedals";
import { SteeringWheel } from "./interior/steering-wheel";

export type PickupMaterials = PickupCabProps["materials"];

export function PickupCabInterior({
  materials,
}: {
  materials: PickupMaterials;
}) {
  const d = getPickupDetailMaterials();
  const kadamolStyles = useMemo(
    () => PICKUP_CAB_INTERIOR.seatX.map(() => randomKadamolStyle()),
    [],
  );

  return (
    <>
      <CabinFloor d={d} darkMat={materials.dark} />
      <CabinSeating d={d} kadamolStyles={kadamolStyles} />
      <CabinDoorCards d={d} darkMat={materials.dark} />
      <Dashboard d={d} darkMat={materials.dark} />
      <SteeringWheel d={d} />
      <FootPedals d={d} />
      <FloorControls d={d} chromeMat={materials.chrome} />
    </>
  );
}
