"use client";

import { useEffect, useMemo } from "react";
import type { BufferGeometry } from "three";
import {
  PICKUP,
  REAR_AXLE_Z,
} from "../../../config/vehicle-visual.config";
import { createBedSideGeometry } from "../../../geometry/pickup";
import { Box, Cyl } from "../../primitives";
import { PICKUP_BED } from "../pickup.config";
import type { PickupMaterials } from "./types";

const WALL_INNER_X = PICKUP_BED.width / 2 - 0.14;
const RAIL_X = PICKUP_BED.width / 2 - 0.035;
const FLOOR_TOP = PICKUP.bedFloorY; // 0.5
const LINER_TOP = 1.0;

/** Horizontal stampings on the inner bed-wall liner. */
const INNER_RIB_YS = [0.54, 0.68, 0.82] as const;
/** Tie-down cleats, low on the liner wall (Z offsets from bed center). */
const TIE_DOWN_OFFSETS = [-0.75, -0.5, -0.25] as const;
/** Stake-pocket recesses on the rail cap (Z offsets from bed center). */
const STAKE_POCKET_OFFSETS = [-0.72, 0.0, 0.72] as const;
/** Floor drain plugs (Z offsets from bed center). */
const FLOOR_DRAIN_OFFSETS = [-0.45, 0.45] as const;
/** Vertical stampings on the bulkhead face. */
const BULKHEAD_RIB_XS = [-0.55, -0.2, 0.2, 0.55] as const;
/** Bolts along the liner top edge (Z offsets from bed center). */
const LINER_BOLT_OFFSETS = [-0.7, -0.35, 0, 0.35, 0.7] as const;

// Rear wheel-well tubs intrude into the bed.
const TUB_INNER_X = WALL_INNER_X - 0.115; // ≈ 0.67
const TUB_TOP_Y = FLOOR_TOP + 0.28;       // ≈ 0.78
const TUB_LEN = 0.95;

interface BedSideProps {
  materials: PickupMaterials;
  side: 1 | -1;
  centerZ: number;
  length: number;
}

interface BedSidePanelProps {
  materials: PickupMaterials;
  bedSide: BufferGeometry;
  side: 1 | -1;
}

function BedSidePanel({ materials, bedSide, side }: BedSidePanelProps) {
  return (
    <mesh
      geometry={bedSide}
      material={materials.paint}
      position={[side * RAIL_X, 0, 0]}
      castShadow
    />
  );
}

function BedRailCap({ materials, side, centerZ, length }: BedSideProps) {
  return (
    <>
      <Box
        p={[side * RAIL_X, 1.03, centerZ]}
        s={[0.09, 0.025, length + 0.06]}
        m={materials.trim}
        shadow={false}
      />
      {/* Front / rear end caps */}
      {[-1, 1].map((end) => (
        <Box
          key={end}
          p={[side * RAIL_X, 1.03, centerZ + end * (length / 2 + 0.03)]}
          s={[0.095, 0.03, 0.04]}
          m={materials.dark}
          shadow={false}
        />
      ))}
      {/* Stake-pocket recesses with a flip-up D-ring */}
      {STAKE_POCKET_OFFSETS.map((off) => (
        <group key={off}>
          <Box
            p={[side * RAIL_X, 1.045, centerZ + off]}
            s={[0.1, 0.012, 0.14]}
            m={materials.dark}
            shadow={false}
          />
          <Box
            p={[side * RAIL_X, 1.06, centerZ + off]}
            s={[0.018, 0.018, 0.018]}
            m={materials.chrome}
            shadow={false}
          />
          <mesh
            position={[side * RAIL_X, 1.075, centerZ + off]}
            rotation={[Math.PI / 2, 0, 0]}
            material={materials.chrome}
            castShadow={false}
          >
            <torusGeometry args={[0.018, 0.005, 6, 10]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

function BedInnerLiner({ materials, side, centerZ, length }: BedSideProps) {
  return (
    <>
      <Box
        p={[side * WALL_INNER_X, 0.68, centerZ]}
        s={[0.03, LINER_TOP - FLOOR_TOP, length - 0.16]}
        m={materials.dark}
        shadow={false}
      />
      {/* Horizontal stamped ribs */}
      {INNER_RIB_YS.map((y) => (
        <Box
          key={y}
          p={[side * (WALL_INNER_X - 0.018), y, centerZ]}
          s={[0.012, 0.025, length - 0.3]}
          m={materials.trim}
          shadow={false}
        />
      ))}
      {/* Rivets along the top edge of the liner */}
      {LINER_BOLT_OFFSETS.map((off) => (
        <Cyl
          key={off}
          p={[
            side * (WALL_INNER_X - 0.03),
            LINER_TOP - 0.03,
            centerZ + off,
          ]}
          r={0.008}
          len={0.006}
          m={materials.chrome}
          rot={[0, 0, Math.PI / 2]}
          shadow={false}
        />
      ))}
      {/* Tie-down cleats low on the liner wall */}
      {TIE_DOWN_OFFSETS.map((off) => (
        <Box
          key={off}
          p={[side * (WALL_INNER_X - 0.03), FLOOR_TOP + 0.1, centerZ + off]}
          s={[0.035, 0.05, 0.08]}
          m={materials.chrome}
          shadow={false}
        />
      ))}
    </>
  );
}

interface BedWheelWellTubProps {
  materials: PickupMaterials;
  side: 1 | -1;
}

function BedWheelWellTub({ materials, side }: BedWheelWellTubProps) {
  const x = side * TUB_INNER_X;
  const midY = (FLOOR_TOP + TUB_TOP_Y) / 2;

  return (
    <group>
      <Box
        p={[x, midY, REAR_AXLE_Z]}
        s={[0.23, TUB_TOP_Y - FLOOR_TOP, TUB_LEN]}
        m={materials.dark}
      />
      {/* Top trim */}
      <Box
        p={[x, TUB_TOP_Y + 0.006, REAR_AXLE_Z]}
        s={[0.235, 0.012, TUB_LEN + 0.02]}
        m={materials.trim}
        shadow={false}
      />
      {/* Front / rear vertical seams */}
      {[-1, 1].map((end) => (
        <Box
          key={end}
          p={[
            x - side * 0.005,
            midY,
            REAR_AXLE_Z + (end * TUB_LEN) / 2,
          ]}
          s={[0.24, TUB_TOP_Y - FLOOR_TOP, 0.012]}
          m={materials.trim}
          shadow={false}
        />
      ))}
    </group>
  );
}

interface BedBulkheadProps {
  materials: PickupMaterials;
  width: number;
  frontZ: number;
}

function BedBulkhead({ materials, width, frontZ }: BedBulkheadProps) {
  return (
    <>
      <Box
        p={[0, 0.68, frontZ + 0.06]}
        s={[width - 0.2, LINER_TOP - FLOOR_TOP, 0.05]}
        m={materials.paint}
      />
      {/* Vertical stampings on the bed-facing surface */}
      {BULKHEAD_RIB_XS.map((x) => (
        <Box
          key={x}
          p={[x, 0.68, frontZ + 0.088]}
          s={[0.03, 0.4, 0.012]}
          m={materials.trim}
          shadow={false}
        />
      ))}
      {/* Small access hatch centred low on the bulkhead */}
      <Box
        p={[0, 0.56, frontZ + 0.088]}
        s={[0.35, 0.18, 0.012]}
        m={materials.dark}
        shadow={false}
      />
      <Box
        p={[0, 0.56, frontZ + 0.094]}
        s={[0.32, 0.15, 0.006]}
        m={materials.trim}
        shadow={false}
      />
      {/* Rubber protector cap along the top edge */}
      <Box
        p={[0, 0.97, frontZ + 0.09]}
        s={[width - 0.22, 0.08, 0.02]}
        m={materials.dark}
        shadow={false}
      />
    </>
  );
}

interface BedFloorProps {
  materials: PickupMaterials;
  width: number;
  length: number;
  centerZ: number;
  floorRibsX: readonly number[];
}

function BedFloor({
  materials,
  width,
  length,
  centerZ,
  floorRibsX,
}: BedFloorProps) {
  return (
    <>
      <Box
        p={[0, FLOOR_TOP - 0.04, centerZ]}
        s={[width - 0.12, 0.08, length]}
        m={materials.dark}
      />
      {floorRibsX.map((x) => (
        <Box
          key={x}
          p={[x, FLOOR_TOP + 0.006, centerZ]}
          s={[0.04, 0.012, length - 0.2]}
          m={materials.trim}
          shadow={false}
        />
      ))}
      {/* Floor drain plugs */}
      {FLOOR_DRAIN_OFFSETS.map((off) => (
        <Cyl
          key={off}
          p={[0, FLOOR_TOP + 0.003, centerZ + off]}
          r={0.025}
          len={0.006}
          m={materials.trim}
          shadow={false}
        />
      ))}
      {/* Seam where the floor meets each liner wall */}
      {[-1, 1].map((s) => (
        <Box
          key={s}
          p={[s * (width / 2 - 0.14), FLOOR_TOP + 0.002, centerZ]}
          s={[0.02, 0.006, length - 0.16]}
          m={materials.trim}
          shadow={false}
        />
      ))}
    </>
  );
}

interface BedEnclosureProps {
  materials: PickupMaterials;
}

export function BedEnclosure({ materials }: BedEnclosureProps) {
  const bedSide = useMemo(createBedSideGeometry, []);
  const { width, centerZ, length, floorRibsX } = PICKUP_BED;
  const frontZ = centerZ - length / 2; // ⚠️ see note above — this is the tailgate end

  useEffect(() => () => bedSide.dispose(), [bedSide]);

  return (
    <>
      {([-1, 1] as const).map((side) => (
        <group key={side}>
          <BedSidePanel materials={materials} bedSide={bedSide} side={side} />
          <BedRailCap
            materials={materials}
            side={side}
            centerZ={centerZ}
            length={length}
          />
          <BedInnerLiner
            materials={materials}
            side={side}
            centerZ={centerZ}
            length={length}
          />
          <BedWheelWellTub materials={materials} side={side} />
        </group>
      ))}

      <BedBulkhead materials={materials} width={width} frontZ={frontZ} />

      <BedFloor
        materials={materials}
        width={width}
        length={length}
        centerZ={centerZ}
        floorRibsX={floorRibsX}
      />
    </>
  );
}