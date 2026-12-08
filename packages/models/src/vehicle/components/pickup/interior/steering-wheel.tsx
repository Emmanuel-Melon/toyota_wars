"use client";

import { Cyl } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_CAB_INTERIOR } from "../pickup.config";

interface SteeringWheelProps {
  d: PickupDetailMaterials;
}

export function SteeringWheel({ d }: SteeringWheelProps) {
  const { driverX, frontZ, wheelTilt } = PICKUP_CAB_INTERIOR;

  return (
    <>
      {/* column */}
      <Cyl
        p={[driverX, 0.86, frontZ - 0.3]}
        r={0.02}
        len={0.3}
        m={d.vinyl}
        rot={[wheelTilt, 0, 0]}
      />
      {/* wheel: rim, hub, three spokes, in the wheel's own plane */}
      <group
        position={[driverX, 1.0, frontZ - 0.385]}
        rotation={[wheelTilt, 0, 0]}
      >
        <mesh material={d.vinyl}>
          <torusGeometry args={[0.16, 0.018, 12, 32]} />
        </mesh>
        <Cyl
          p={[0, 0, 0]}
          r={0.035}
          len={0.05}
          m={d.vinyl}
          rot={[Math.PI / 2, 0, 0]}
        />
        <mesh material={d.vinyl}>
          <boxGeometry args={[0.3, 0.018, 0.016]} />
        </mesh>
        <mesh position={[0, -0.075, 0]} material={d.vinyl}>
          <boxGeometry args={[0.018, 0.15, 0.016]} />
        </mesh>
      </group>
    </>
  );
}
