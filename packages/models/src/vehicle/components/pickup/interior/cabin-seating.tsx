"use client";

import { poses, Soldier } from "../../../../soldier";
import type { KadamolStyle } from "../../../../soldier/parts/head.extras";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_CAB_INTERIOR } from "../pickup.config";
import { Seat } from "./seat";

interface CabinSeatingProps {
  d: PickupDetailMaterials;
  kadamolStyles: readonly KadamolStyle[];
}

export function CabinSeating({ d, kadamolStyles }: CabinSeatingProps) {
  const { seatX, passengerY, passengerZ } = PICKUP_CAB_INTERIOR;

  return (
    <>
      {/* Seats + occupants */}
      {seatX.map((x, index) => (
        <group key={x} position={[x, 0, 0]}>
          <Seat d={d} />
          <Soldier
            pose={index === 0 ? poses.seatedAiming : poses.seatedLoading}
            position={[0, passengerY, passengerZ]}
            scale={0.9}
            loadout={{ vest: false, radio: false }}
            palette={{ kadamol: kadamolStyles[index] }}
            staticPose
            batch={false}
          />
        </group>
      ))}
    </>
  );
}
