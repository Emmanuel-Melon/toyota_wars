"use client";

import { PICKUP } from "../../../config/vehicle-visual.config";
import { Box, Cyl } from "../../primitives";
import { PICKUP_BED } from "../pickup.config";
import type { PickupMaterials } from "./types";

const TAILGATE_PANEL_Z = PICKUP.rearZ + 0.04; // -2.61, panel center
const TAILGATE_BOTTOM = 0.49;
const HINGE_XS = [-0.6, 0, 0.6] as const;
const CABLE_SIDES = [-1, 1] as const;
const LATCH_SIDES = [-1, 1] as const;
const TAILLIGHT_SIDES = [-1, 1] as const;

interface TailgatePieceProps {
  materials: PickupMaterials;
}

interface TailgateWidePieceProps extends TailgatePieceProps {
  width: number;
}

function TailgatePanel({ materials, width }: TailgateWidePieceProps) {
  return (
    <>
      <Box
        p={[0, 0.72, TAILGATE_PANEL_Z]}
        s={[width - 0.14, 0.46, 0.06]}
        m={materials.paint}
      />
      {[0.6, 0.86].map((y) => (
        <Box
          key={y}
          p={[0, y, PICKUP.rearZ + 0.005]}
          s={[width - 0.34, 0.02, 0.012]}
          m={materials.dark}
          shadow={false}
        />
      ))}
    </>
  );
}

function TailgateTrim({ materials, width }: TailgateWidePieceProps) {
  return (
    <>
      {/* Embossed center brand strip — protrudes from the rear face */}
      <Box
        p={[0, 0.72, PICKUP.rearZ - 0.035]}
        s={[0.72, 0.12, 0.01]}
        m={materials.paint}
        shadow={false}
      />
      <Box
        p={[0, 0.72, PICKUP.rearZ - 0.042]}
        s={[0.52, 0.055, 0.006]}
        m={materials.trim}
        shadow={false}
      />
      {/* Top edge cap */}
      <Box
        p={[0, 0.962, PICKUP.rearZ + 0.045]}
        s={[width - 0.1, 0.028, 0.08]}
        m={materials.trim}
        shadow={false}
      />
    </>
  );
}

function TailgateHandle({ materials }: TailgatePieceProps) {
  return (
    <>
      {/* Handle recess */}
      <Box
        p={[0, 0.78, PICKUP.rearZ + 0.002]}
        s={[0.3, 0.08, 0.02]}
        m={materials.dark}
        shadow={false}
      />
      {/* Chrome pull handle */}
      <Box
        p={[0, 0.78, PICKUP.rearZ + 0.005]}
        s={[0.25, 0.05, 0.03]}
        m={materials.chrome}
        shadow={false}
      />
      {/* Backup camera housing */}
      <Box
        p={[0, 0.855, PICKUP.rearZ + 0.01]}
        s={[0.05, 0.03, 0.02]}
        m={materials.dark}
        shadow={false}
      />
      {/* Camera lens — protrudes from the housing, facing rearward */}
      <Box
        p={[0, 0.855, PICKUP.rearZ - 0.01]}
        s={[0.02, 0.014, 0.006]}
        m={materials.chrome}
        shadow={false}
      />
    </>
  );
}

function TailgateHinges({ materials }: TailgatePieceProps) {
  return (
    <>
      {HINGE_XS.map((x) => (
        <group key={x}>
          <Cyl
            p={[x, TAILGATE_BOTTOM, PICKUP.rearZ + 0.02]}
            r={0.025}
            len={0.3}
            m={materials.dark}
            rot={[0, 0, Math.PI / 2]}
          />
          {/* Chrome pivot caps at both ends of the barrel */}
          {[-1, 1].map((s) => (
            <Cyl
              key={s}
              p={[x + s * 0.16, TAILGATE_BOTTOM, PICKUP.rearZ + 0.02]}
              r={0.028}
              len={0.012}
              m={materials.chrome}
              rot={[0, 0, Math.PI / 2]}
              shadow={false}
            />
          ))}
        </group>
      ))}
    </>
  );
}

function TailgateCables({ materials }: TailgatePieceProps) {
  const { width } = PICKUP_BED;

  return (
    <>
      {CABLE_SIDES.map((side) => (
        <group key={side}>
          {/* Cable */}
          <Box
            p={[side * (width / 2 - 0.18), 0.82, PICKUP.rearZ + 0.09]}
            s={[0.012, 0.012, 0.3]}
            m={materials.dark}
            r={[0.55, 0, 0]}
            shadow={false}
          />
          {/* Body-side mount plate */}
          <Box
            p={[side * (width / 2 - 0.1), 0.72, PICKUP.rearZ + 0.18]}
            s={[0.04, 0.02, 0.02]}
            m={materials.dark}
            shadow={false}
          />
        </group>
      ))}
    </>
  );
}

function TailgateLatches({ materials }: TailgatePieceProps) {
  const { width } = PICKUP_BED;

  return (
    <>
      {LATCH_SIDES.map((side) => (
        <Box
          key={side}
          p={[side * (width / 2 - 0.06), 0.9, PICKUP.rearZ + 0.02]}
          s={[0.04, 0.03, 0.05]}
          m={materials.dark}
          shadow={false}
        />
      ))}
    </>
  );
}

interface TaillightProps extends TailgatePieceProps {
  side: 1 | -1;
}

function Taillight({ materials, side }: TaillightProps) {
  return (
    <group>
      <Box
        p={[side * 0.88, 0.8, PICKUP.rearZ]}
        s={[0.1, 0.24, 0.03]}
        m={materials.dark}
        shadow={false}
      />
      <Box
        p={[side * 0.88, 0.8, PICKUP.rearZ - 0.015]}
        s={[0.08, 0.2, 0.04]}
        m={materials.taillight}
        shadow={false}
      />
      {/* Reverse lamp segment */}
      <Box
        p={[side * 0.88, 0.865, PICKUP.rearZ - 0.037]}
        s={[0.085, 0.05, 0.01]}
        m={materials.chrome}
        shadow={false}
      />
      {/* Lower divider strip */}
      <Box
        p={[side * 0.88, 0.73, PICKUP.rearZ - 0.037]}
        s={[0.085, 0.022, 0.01]}
        m={materials.dark}
        shadow={false}
      />
    </group>
  );
}

interface TailgateAssemblyProps {
  materials: PickupMaterials;
}

export function TailgateAssembly({ materials }: TailgateAssemblyProps) {
  const { width } = PICKUP_BED;

  return (
    <>
      <TailgatePanel materials={materials} width={width} />
      <TailgateTrim materials={materials} width={width} />
      <TailgateHandle materials={materials} />
      <TailgateHinges materials={materials} />
      <TailgateCables materials={materials} />
      <TailgateLatches materials={materials} />
      {TAILLIGHT_SIDES.map((side) => (
        <Taillight key={side} materials={materials} side={side} />
      ))}
    </>
  );
}