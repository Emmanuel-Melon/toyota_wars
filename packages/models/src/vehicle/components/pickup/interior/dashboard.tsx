"use client";

import type { Material } from "three";
import { Box } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";
import { PICKUP_CAB_INTERIOR } from "../pickup.config";
import { Gauges } from "./gauges";

interface DashboardProps {
  d: PickupDetailMaterials;
  darkMat: Material;
}

export function Dashboard({ d, darkMat }: DashboardProps) {
  const { driverX, dashZ } = PICKUP_CAB_INTERIOR;

  return (
    <>
      {/* Dash, cowl, instrument hood, top pad */}
      <Box p={[0, 0.82, dashZ]} s={[1.75, 0.3, 0.32]} m={darkMat} />
      <Box
        p={[0, 0.975, dashZ + 0.01]}
        s={[1.72, 0.03, 0.3]}
        m={d.vinyl}
        shadow={false}
      />
      <Box
        p={[driverX, 0.99, dashZ - 0.02]}
        s={[0.4, 0.08, 0.18]}
        m={darkMat}
        shadow={false}
      />
      <Gauges d={d} />

      {/* Center stack: vents, radio, glovebox seam */}
      {[-0.07, 0.07].map((dx) => (
        <Box
          key={dx}
          p={[dx, 0.9, dashZ - 0.165]}
          s={[0.1, 0.035, 0.012]}
          m={d.gaugeFace}
          shadow={false}
        />
      ))}
      <Box
        p={[0, 0.82, dashZ - 0.165]}
        s={[0.2, 0.07, 0.012]}
        m={d.gaugeFace}
        shadow={false}
      />
      <Box
        p={[-driverX, 0.78, dashZ - 0.165]}
        s={[0.36, 0.14, 0.008]}
        m={d.vinyl}
        shadow={false}
      />
    </>
  );
}
