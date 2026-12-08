// packages/models/src/vehicle/components/pickup/cab/cab-full-roof-extras.tsx
"use client";

import type { PickupCabProps } from "../../../types";
import { Cyl, Sphere, Box } from "../../primitives";
import type { PickupCabMaterials } from "./types";

interface CabFullRoofExtrasProps {
  materials: PickupCabMaterials;
  windows?: PickupCabProps["windows"];
}

const CLEARANCE_XS = [-0.4, -0.2, 0, 0.2, 0.4] as const;

export function CabFullRoofExtras({
  materials,
  windows,
}: CabFullRoofExtrasProps) {
  return (
    <>
      {/* Rear-cab fill panel */}
      <Box p={[0, 1.17, -0.1]} s={[1.83, 0.36, 0.1]} m={materials.paint} />
      {windows}

      {/* Roof seams (rain gutters) — fore-aft dark strips on the roof crown */}
      {[-1, 1].map((side) => (
        <Box
          key={`seam-${side}`}
          p={[side * 0.62, 1.545, -0.45]}
          s={[0.018, 0.008, 1.55]}
          m={materials.dark}
          shadow={false}
        />
      ))}

      {/* Visor / marker bar base */}
      <Box p={[0, 1.58, 0.12]} s={[1.1, 0.07, 0.16]} m={materials.dark} />

      {/* Five individual amber clearance lights on the visor face */}
      {CLEARANCE_XS.map((x) => (
        <group key={`marker-${x}`}>
          <Box
            p={[x, 1.58, 0.203]}
            s={[0.072, 0.052, 0.014]}
            m={materials.dark}
            shadow={false}
          />
          <Box
            p={[x, 1.58, 0.211]}
            s={[0.05, 0.032, 0.006]}
            m={materials.glass}
            shadow={false}
          />
        </group>
      ))}

      {/* Third brake light (CHMSL) at the top of the rear window */}
      <Box
        p={[0, 1.40, -1.30]}
        s={[0.24, 0.045, 0.018]}
        m={materials.dark}
        shadow={false}
      />
      <Box
        p={[0, 1.40, -1.292]}
        s={[0.20, 0.026, 0.005]}
        m={materials.glass}
        shadow={false}
      />

      {/* AM/FM roof whip antenna — base + whip + tip */}
      <Cyl
        p={[0.62, 1.545, -0.55]}
        r={0.028}
        len={0.035}
        m={materials.dark}
        segments={10}
      />
      <Cyl
        p={[0.62, 1.75, -0.55]}
        r={0.007}
        len={0.38}
        m={materials.dark}
        segments={8}
        rot={[0.14, 0, 0]}
      />
      <Sphere
        p={[0.62, 1.94, -0.585]}
        r={0.018}
        m={materials.dark}
        shadow={false}
      />
    </>
  );
}
