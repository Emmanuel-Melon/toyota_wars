// packages/models/src/vehicle/components/pickup/pickup-shell.tsx
"use client";

import { useEffect, useMemo } from "react";
import type { PickupShellProps } from "../../types";
import {
  ARCH_CY,
  BEVEL,
  FRONT_AXLE_Z,
  PICKUP,
  REAR_AXLE_Z,
} from "../../config/vehicle-visual.config";
import { createFlareGeometry } from "../../geometry/pickup";
import { Box, Cyl } from "../primitives";
import { getPickupDetailMaterials } from "./pickup-detail-materials";

/** Front brush guard. Set to false for a stock look. */
const BULL_BAR = true;

const width = PICKUP.width;
const frontZ = PICKUP.frontZ + BEVEL;
const axles = [FRONT_AXLE_Z, REAR_AXLE_Z];
const CROSSMEMBER_ZS = [-0.65, 0.75] as const;
const GRILLE_SLATS = [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4] as const;
const TANK_STRAP_ZS = [-1.25, -2.25] as const;
const HALF = Math.PI / 2;

export function PickupShell({ materials, children }: PickupShellProps) {
  const d = getPickupDetailMaterials();
  const flare = useMemo(createFlareGeometry, []);
  useEffect(() => () => flare.dispose(), [flare]);

  return (
    <>
      {/* Grille: dark surround, vertical slats, chrome bar and badge */}
      <Box p={[0, 0.34, frontZ + 0.015]} s={[1.0, 0.2, 0.03]} m={materials.dark} />
      {GRILLE_SLATS.map((x) => (
        <Box
          key={x}
          p={[x, 0.34, frontZ + 0.028]}
          s={[0.022, 0.17, 0.02]}
          m={materials.trim}
          shadow={false}
        />
      ))}
      <Box p={[0, 0.34, frontZ + 0.035]} s={[1.1, 0.03, 0.02]} m={materials.chrome} />
      <Cyl p={[0, 0.34, frontZ + 0.048]} r={0.04} len={0.012} m={materials.chrome} rot={[HALF, 0, 0]} />

      {/* Round headlights: housing, chrome ring, lens, reflector */}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Cyl p={[side * 0.66, 0.45, frontZ + 0.012]} r={0.118} len={0.035} m={materials.dark} rot={[HALF, 0, 0]} />
          <Cyl p={[side * 0.66, 0.45, frontZ + 0.03]} r={0.09} len={0.03} m={d.reflector} rot={[HALF, 0, 0]} />
          <Cyl p={[side * 0.66, 0.45, frontZ + 0.042]} r={0.085} len={0.02} m={materials.headlight} rot={[HALF, 0, 0]} />
          <mesh position={[side * 0.66, 0.45, frontZ + 0.036]} material={materials.chrome}>
            <torusGeometry args={[0.097, 0.012, 8, 28]} />
          </mesh>
        </group>
      ))}

      {/* Front bumper with end caps */}
      <Box p={[0, 0.06, frontZ + 0.12]} s={[width + 0.06, 0.2, 0.2]} m={materials.trim} />
      {[-1, 1].map((side) => (
        <group key={side}>
          <Box
            p={[side * (width / 2 + 0.01), 0.06, frontZ + 0.12]}
            s={[0.06, 0.22, 0.22]}
            m={materials.dark}
            shadow={false}
          />
          {/* indicator in the bumper ends */}
          <Box
            p={[side * (width / 2 - 0.12), 0.09, frontZ + 0.222]}
            s={[0.12, 0.06, 0.012]}
            m={d.amber}
            shadow={false}
          />
          {/* fog light */}
          <Cyl p={[side * 0.4, 0.02, frontZ + 0.226]} r={0.045} len={0.014} m={d.reflector} rot={[HALF, 0, 0]} />
          {/* tow hook */}
          <mesh position={[side * 0.52, -0.02, frontZ + 0.236]} material={d.steel}>
            <torusGeometry args={[0.032, 0.009, 6, 14]} />
          </mesh>
        </group>
      ))}
      <Box p={[0, -0.045, frontZ + 0.13]} s={[0.96, 0.025, 0.16]} m={materials.dark} shadow={false} />

      {/* License plate with frame, recessed bumper step above it */}
      <Box p={[0, 0.08, frontZ + 0.222]} s={[0.38, 0.19, 0.01]} m={materials.dark} shadow={false} />
      <Box p={[0, 0.08, frontZ + 0.229]} s={[0.34, 0.15, 0.006]} m={d.plate} shadow={false} />
      <Box p={[0, 0.172, frontZ + 0.12]} s={[0.9, 0.012, 0.18]} m={d.rubber} shadow={false} />

      {BULL_BAR && (
        <group>
          {[-1, 1].map((side) => (
            <Cyl
              key={side}
              p={[side * 0.38, 0.4, frontZ + 0.2]}
              r={0.022}
              len={0.5}
              m={materials.dark}
            />
          ))}
          <Cyl p={[0, 0.65, frontZ + 0.2]} r={0.02} len={0.76} m={materials.dark} rot={[0, 0, HALF]} />
          <Cyl p={[0, 0.34, frontZ + 0.2]} r={0.016} len={0.76} m={materials.dark} rot={[0, 0, HALF]} />
          {[-1, 1].map((side) => (
            <Cyl
              key={side}
              p={[side * 0.38, 0.19, frontZ + 0.2]}
              r={0.026}
              len={0.06}
              m={d.steel}
            />
          ))}
        </group>
      )}

      {/* Wheel arch flares */}
      {axles.flatMap((z) =>
        [-1, 1].map((side) => (
          <mesh
            key={`${z}:${side}`}
            geometry={flare}
            material={materials.dark}
            position={[side * (width / 2 + 0.01), ARCH_CY, z]}
          />
        )),
      )}

      {children}

      {/* Underbody: fuel tank with straps, frame rails, crossmembers */}
      <Box p={[0, 0.2, -1.75]} s={[1.4, 0.3, 1.7]} m={materials.dark} shadow={false} />
      {TANK_STRAP_ZS.map((z) => (
        <Box key={z} p={[0, 0.2, z]} s={[1.43, 0.33, 0.035]} m={d.leaf} shadow={false} />
      ))}
      {[-1, 1].map((side) => (
        <Box key={side} p={[side * 0.55, 0.06, 0]} s={[0.1, 0.14, 4.9]} m={materials.dark} shadow={false} />
      ))}
      {CROSSMEMBER_ZS.map((z) => (
        <Box key={z} p={[0, 0.06, z]} s={[1.05, 0.1, 0.1]} m={materials.dark} shadow={false} />
      ))}

      {/* Axles, differential housings and covers */}
      {axles.map((z) => (
        <group key={z}>
          <Box p={[0, ARCH_CY, z]} s={[width - 0.15, 0.09, 0.09]} m={materials.dark} shadow={false} />
          <mesh position={[0, ARCH_CY, z]} material={materials.dark}>
            <sphereGeometry args={[0.13, 12, 8]} />
          </mesh>
          <Cyl p={[0, ARCH_CY, z + 0.11]} r={0.075} len={0.04} m={d.steel} rot={[HALF, 0, 0]} />
          {/* shocks */}
          {[-1, 1].map((side) => (
            <Cyl
              key={side}
              p={[side * 0.62, ARCH_CY + 0.14, z + 0.14]}
              r={0.018}
              len={0.3}
              m={d.steel}
            />
          ))}
        </group>
      ))}

      {/* Front coil springs */}
      {[-1, 1].map((side) => (
        <Cyl
          key={side}
          p={[side * 0.5, ARCH_CY + 0.13, FRONT_AXLE_Z]}
          r={0.055}
          len={0.22}
          m={d.leaf}
        />
      ))}

      {/* Rear leaf spring stacks */}
      {[-1, 1].map((side) => (
        <group key={side}>
          {[0.9, 0.72, 0.54].map((len, i) => (
            <Box
              key={len}
              p={[side * 0.55, ARCH_CY + 0.1 - i * 0.045, REAR_AXLE_Z]}
              s={[0.07, 0.035, len]}
              m={d.leaf}
              shadow={false}
            />
          ))}
        </group>
      ))}

      {/* Driveshaft */}
      <Cyl p={[0.42, 0, -1.6]} r={0.04} len={2.1} m={materials.dark} rot={[HALF, 0, 0]} />

      {/* Exhaust: pipe and muffler */}
      <Cyl p={[-0.42, 0, -1.4]} r={0.03} len={2.2} m={d.exhaust} rot={[HALF, 0, 0]} />
      <Cyl p={[-0.42, 0.01, -2.35]} r={0.085} len={0.55} m={d.exhaust} rot={[HALF, 0, 0]} />
    </>
  );
}