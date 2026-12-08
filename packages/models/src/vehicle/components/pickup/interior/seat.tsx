"use client";

import { Box, Cyl } from "../../primitives";
import type { PickupDetailMaterials } from "../pickup-detail-materials";

interface SeatProps {
  d: PickupDetailMaterials;
}

export function Seat({ d }: SeatProps) {
  return (
    <>
      {/* frame + cushion with side bolsters and a raised front lip */}
      <Box
        p={[0, 0.37, -0.12]}
        s={[0.4, 0.06, 0.44]}
        m={d.vinyl}
        shadow={false}
      />
      <Box p={[0, 0.43, -0.12]} s={[0.46, 0.1, 0.5]} m={d.seatFabric} />
      {[-1, 1].map((s) => (
        <Box
          key={s}
          p={[s * 0.2, 0.475, -0.12]}
          s={[0.06, 0.07, 0.46]}
          m={d.seatBolster}
          shadow={false}
        />
      ))}
      <Box
        p={[0, 0.465, 0.1]}
        s={[0.4, 0.05, 0.08]}
        m={d.seatBolster}
        shadow={false}
      />

      {/* backrest with wings and lumbar panel */}
      <Box p={[0, 0.72, -0.4]} s={[0.46, 0.5, 0.12]} m={d.seatFabric} />
      {[-1, 1].map((s) => (
        <Box
          key={s}
          p={[s * 0.2, 0.74, -0.35]}
          s={[0.06, 0.44, 0.07]}
          m={d.seatBolster}
          shadow={false}
        />
      ))}
      <Box
        p={[0, 0.62, -0.335]}
        s={[0.3, 0.16, 0.02]}
        m={d.seatBolster}
        shadow={false}
      />

      {/* headrest on posts */}
      {[-1, 1].map((s) => (
        <Cyl
          key={s}
          p={[s * 0.07, 0.975, -0.4]}
          r={0.009}
          len={0.1}
          m={d.steel}
        />
      ))}
      <Box
        p={[0, 1.04, -0.4]}
        s={[0.26, 0.14, 0.09]}
        m={d.seatFabric}
        shadow={false}
      />
    </>
  );
}
