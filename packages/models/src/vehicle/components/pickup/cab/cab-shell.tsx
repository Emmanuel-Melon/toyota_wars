// packages/models/src/vehicle/components/pickup/cab/cab-shell.tsx
"use client";

import type { BufferGeometry } from "three";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import type { PickupCabMaterials } from "./types";

interface CabShellProps {
  cab: BufferGeometry;
  materials: PickupCabMaterials;
  d: PickupDetailMaterials;
  cutaway: boolean;
}

export function CabShell({ cab, materials, d, cutaway }: CabShellProps) {
  return (
    <>
      <mesh geometry={cab} material={materials.paint} castShadow />
      {cutaway && <mesh geometry={cab} material={d.cabInner} />}
    </>
  );
}
