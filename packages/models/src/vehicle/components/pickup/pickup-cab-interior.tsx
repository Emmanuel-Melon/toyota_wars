// packages/models/src/vehicle/components/pickup/pickup-cab-interior.tsx
"use client";

import { useMemo } from "react";
import { PICKUP, PICKUP_CUTAWAY } from "../../config/vehicle-visual.config";
import type { PickupCabProps } from "../../types";
import { poses, Soldier } from "../../../soldier";
import { randomKadamolStyle } from "../../../soldier/parts/head.extras";
import { Box, Cyl } from "../primitives";
import { getPickupDetailMaterials, type PickupDetailMaterials } from "./pickup-detail-materials";

export type PickupMaterials = PickupCabProps["materials"];

const SEAT_X = [-0.4, 0.4] as const;
const PASSENGER_Y = 0.56;
const PASSENGER_Z = -0.22;
const { driverX, frontZ } = PICKUP_CUTAWAY;
const DOOR_CARD_X = PICKUP.width / 2 - 0.1;
const WHEEL_TILT = -0.45; // wheel plane leans ~26 degrees back toward the driver

function Seat({ d }: { d: PickupDetailMaterials }) {
  return (
    <>
      {/* frame + cushion with side bolsters and a raised front lip */}
      <Box p={[0, 0.37, -0.12]} s={[0.4, 0.06, 0.44]} m={d.vinyl} shadow={false} />
      <Box p={[0, 0.43, -0.12]} s={[0.46, 0.1, 0.5]} m={d.seatFabric} />
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * 0.2, 0.475, -0.12]} s={[0.06, 0.07, 0.46]} m={d.seatBolster} shadow={false} />
      ))}
      <Box p={[0, 0.465, 0.1]} s={[0.4, 0.05, 0.08]} m={d.seatBolster} shadow={false} />

      {/* backrest with wings and lumbar panel */}
      <Box p={[0, 0.72, -0.4]} s={[0.46, 0.5, 0.12]} m={d.seatFabric} />
      {[-1, 1].map((s) => (
        <Box key={s} p={[s * 0.2, 0.74, -0.35]} s={[0.06, 0.44, 0.07]} m={d.seatBolster} shadow={false} />
      ))}
      <Box p={[0, 0.62, -0.335]} s={[0.3, 0.16, 0.02]} m={d.seatBolster} shadow={false} />

      {/* headrest on posts */}
      {[-1, 1].map((s) => (
        <Cyl key={s} p={[s * 0.07, 0.975, -0.4]} r={0.009} len={0.1} m={d.steel} />
      ))}
      <Box p={[0, 1.04, -0.4]} s={[0.26, 0.14, 0.09]} m={d.seatFabric} shadow={false} />
    </>
  );
}

function SteeringWheel({ d }: { d: PickupDetailMaterials }) {
  return (
    <>
      {/* column */}
      <Cyl
        p={[driverX, 0.86, frontZ - 0.3]}
        r={0.02}
        len={0.3}
        m={d.vinyl}
        rot={[WHEEL_TILT, 0, 0]}
      />
      {/* wheel: rim, hub, three spokes, in the wheel's own plane */}
      <group position={[driverX, 1.0, frontZ - 0.385]} rotation={[WHEEL_TILT, 0, 0]}>
        <mesh material={d.vinyl}>
          <torusGeometry args={[0.16, 0.018, 12, 32]} />
        </mesh>
        <Cyl p={[0, 0, 0]} r={0.035} len={0.05} m={d.vinyl} rot={[Math.PI / 2, 0, 0]} />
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

function Gauges({ d }: { d: PickupDetailMaterials }) {
  const z = frontZ - 0.215;
  return (
    <>
      {[-0.09, 0.09].map((dx) => (
        <group key={dx}>
          <Cyl p={[driverX + dx, 0.99, z]} r={0.055} len={0.012} m={d.gaugeRing} rot={[Math.PI / 2, 0, 0]} />
          <Cyl p={[driverX + dx, 0.99, z - 0.004]} r={0.047} len={0.012} m={d.gaugeFace} rot={[Math.PI / 2, 0, 0]} />
          <mesh position={[driverX + dx, 0.99, z - 0.012]} rotation={[0, 0, dx > 0 ? 0.9 : -0.6]} material={d.needle}>
            <boxGeometry args={[0.004, 0.04, 0.002]} />
          </mesh>
        </group>
      ))}
      <Cyl p={[driverX, 0.99, z]} r={0.02} len={0.012} m={d.gaugeFace} rot={[Math.PI / 2, 0, 0]} />
    </>
  );
}

export function PickupCabInterior({ materials }: { materials: PickupMaterials }) {
  const d = getPickupDetailMaterials();
  const dashZ = frontZ - 0.1;
  const kadamolStyles = useMemo(() => SEAT_X.map(() => randomKadamolStyle()), []);

  return (
    <>
      {/* Floor, tunnel, rubber mats */}
      <Box p={[0, 0.3, -0.3]} s={[1.7, 0.04, 1.9]} m={materials.dark} shadow={false} />
      <Box p={[0, 0.36, -0.2]} s={[0.22, 0.1, 1.2]} m={materials.dark} shadow={false} />
      {SEAT_X.map((x) => (
        <Box key={x} p={[x, 0.325, dashZ - 0.5]} s={[0.46, 0.01, 0.5]} m={d.rubber} shadow={false} />
      ))}

      {/* Seats + occupants */}
      {SEAT_X.map((x, index) => (
        <group key={x} position={[x, 0, 0]}>
          <Seat d={d} />
          <Soldier
            pose={index === 0 ? poses.seatedAiming : poses.seatedLoading}
            position={[0, PASSENGER_Y, PASSENGER_Z]}
            scale={0.9}
            loadout={{ vest: false, radio: false }}
            palette={{ kadamol: kadamolStyles[index] }}
          />
        </group>
      ))}

      {/* Door cards with armrests and pulls */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Box p={[s * DOOR_CARD_X, 0.6, -0.05]} s={[0.04, 0.42, 0.95]} m={d.vinyl} shadow={false} />
          <Box p={[s * (DOOR_CARD_X - 0.04), 0.72, -0.05]} s={[0.06, 0.04, 0.34]} m={d.seatBolster} shadow={false} />
          <Box p={[s * (DOOR_CARD_X - 0.035), 0.62, 0.2]} s={[0.04, 0.05, 0.18]} m={materials.dark} shadow={false} />
        </group>
      ))}

      {/* Dash, cowl, instrument hood, top pad */}
      <Box p={[0, 0.82, dashZ]} s={[1.75, 0.3, 0.32]} m={materials.dark} />
      <Box p={[0, 0.975, dashZ + 0.01]} s={[1.72, 0.03, 0.3]} m={d.vinyl} shadow={false} />
      <Box p={[driverX, 0.99, dashZ - 0.02]} s={[0.4, 0.08, 0.18]} m={materials.dark} shadow={false} />
      <Gauges d={d} />

      {/* Center stack: vents, radio, glovebox seam */}
      {[-0.07, 0.07].map((dx) => (
        <Box key={dx} p={[dx, 0.9, dashZ - 0.165]} s={[0.1, 0.035, 0.012]} m={d.gaugeFace} shadow={false} />
      ))}
      <Box p={[0, 0.82, dashZ - 0.165]} s={[0.2, 0.07, 0.012]} m={d.gaugeFace} shadow={false} />
      <Box p={[-driverX, 0.78, dashZ - 0.165]} s={[0.36, 0.14, 0.008]} m={d.vinyl} shadow={false} />

      <SteeringWheel d={d} />

      {/* Pedals and footrest */}
      {[-0.07, 0, 0.07].map((dx) => (
        <Box
          key={dx}
          p={[driverX + dx, 0.42, frontZ - 0.26]}
          s={[dx === 0 ? 0.05 : 0.04, 0.09, 0.012]}
          m={d.steel}
          shadow={false}
        />
      ))}

      {/* Gear lever, transfer lever, handbrake */}
      <Box p={[0, 0.42, 0.2]} s={[0.1, 0.03, 0.1]} m={d.rubber} shadow={false} />
      <Cyl p={[0, 0.52, 0.2]} r={0.013} len={0.2} m={materials.chrome} />
      <mesh position={[0, 0.63, 0.2]} material={d.vinyl}>
        <sphereGeometry args={[0.028, 10, 8]} />
      </mesh>
      <Cyl p={[0.08, 0.5, 0.3]} r={0.011} len={0.16} m={materials.chrome} rot={[0.25, 0, 0]} />
      <mesh position={[0.08, 0.585, 0.285]} material={d.vinyl}>
        <sphereGeometry args={[0.02, 8, 6]} />
      </mesh>
      <Box p={[-0.09, 0.44, -0.05]} s={[0.025, 0.04, 0.22]} m={d.steel} shadow={false} />
    </>
  );
}