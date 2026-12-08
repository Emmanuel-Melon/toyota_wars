"use client";

import { Cyl } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_CAB_INTERIOR } from "../pickup.config";

interface GaugesProps {
  d: PickupDetailMaterials;
}

export function Gauges({ d }: GaugesProps) {
  const { driverX, frontZ } = PICKUP_CAB_INTERIOR;
  const z = frontZ - 0.215;

  return (
    <>
      {[-0.09, 0.09].map((dx) => (
        <group key={dx}>
          <Cyl
            p={[driverX + dx, 0.99, z]}
            r={0.055}
            len={0.012}
            m={d.gaugeRing}
            rot={[Math.PI / 2, 0, 0]}
          />
          <Cyl
            p={[driverX + dx, 0.99, z - 0.004]}
            r={0.047}
            len={0.012}
            m={d.gaugeFace}
            rot={[Math.PI / 2, 0, 0]}
          />
          <mesh
            position={[driverX + dx, 0.99, z - 0.012]}
            rotation={[0, 0, dx > 0 ? 0.9 : -0.6]}
            material={d.needle}
          >
            <boxGeometry args={[0.004, 0.04, 0.002]} />
          </mesh>
        </group>
      ))}
      <Cyl
        p={[driverX, 0.99, z]}
        r={0.02}
        len={0.012}
        m={d.gaugeFace}
        rot={[Math.PI / 2, 0, 0]}
      />
    </>
  );
}
