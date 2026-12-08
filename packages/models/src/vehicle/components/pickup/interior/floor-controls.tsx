"use client";

import type { Material } from "three";
import { Box, Cyl } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";

interface FloorControlsProps {
  d: PickupDetailMaterials;
  chromeMat: Material;
}

export function FloorControls({ d, chromeMat }: FloorControlsProps) {
  return (
    <>
      {/* Gear lever, transfer lever, handbrake */}
      <Box
        p={[0, 0.42, 0.2]}
        s={[0.1, 0.03, 0.1]}
        m={d.rubber}
        shadow={false}
      />
      <Cyl p={[0, 0.52, 0.2]} r={0.013} len={0.2} m={chromeMat} />
      <mesh position={[0, 0.63, 0.2]} material={d.vinyl}>
        <sphereGeometry args={[0.028, 10, 8]} />
      </mesh>
      <Cyl
        p={[0.08, 0.5, 0.3]}
        r={0.011}
        len={0.16}
        m={chromeMat}
        rot={[0.25, 0, 0]}
      />
      <mesh position={[0.08, 0.585, 0.285]} material={d.vinyl}>
        <sphereGeometry args={[0.02, 8, 6]} />
      </mesh>
      <Box
        p={[-0.09, 0.44, -0.05]}
        s={[0.025, 0.04, 0.22]}
        m={d.steel}
        shadow={false}
      />
    </>
  );
}
