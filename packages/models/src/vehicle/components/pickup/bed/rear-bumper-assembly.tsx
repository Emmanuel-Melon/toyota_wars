"use client";

import { useEffect, useMemo } from "react";
import { MeshStandardMaterial } from "three";
import { PICKUP } from "../../../config/vehicle-visual.config";
import { Box, Cyl } from "../../primitives";
import { PICKUP_BED } from "../pickup.config";
import type { PickupMaterials } from "./types";

const BUMPER_BODY_Z = PICKUP.rearZ - 0.12; // -2.77
const BUMPER_FACE_Z = PICKUP.rearZ - 0.22; // -2.87
const STEP_PAD_Z = BUMPER_BODY_Z - 0.01; // -2.78
const BUMPER_BOLT_XS = [-0.72, -0.24, 0.24, 0.72] as const;
const SONAR_XS = [-0.35, -0.15, 0.15, 0.35] as const;
const STEP_PAD_RIBS_XS = [-0.18, -0.09, 0, 0.09, 0.18] as const;
const SIDES = [-1, 1] as const;

interface BumperPieceProps {
  materials: PickupMaterials;
}

interface BumperWidePieceProps extends BumperPieceProps {
  width: number;
}

function BumperShell({ materials, width }: BumperWidePieceProps) {
  return (
    <>
      {/* Main structural bar */}
      <Box
        p={[0, 0.06, BUMPER_BODY_Z]}
        s={[width, 0.18, 0.2]}
        m={materials.trim}
      />
      {/* Angled end caps */}
      {SIDES.map((side) => (
        <Box
          key={`cap-${side}`}
          p={[side * (width / 2 - 0.03), 0.06, BUMPER_BODY_Z - 0.02]}
          s={[0.06, 0.14, 0.14]}
          m={materials.trim}
          r={[0, side * 0.3, 0]}
        />
      ))}
      {/* Step pad base */}
      <Box
        p={[0, 0.155, STEP_PAD_Z]}
        s={[0.56, 0.015, 0.12]}
        m={materials.dark}
        shadow={false}
      />
      {/* Tread ribs on the step pad */}
      {STEP_PAD_RIBS_XS.map((x) => (
        <Box
          key={`rib-${x}`}
          p={[x, 0.166, STEP_PAD_Z]}
          s={[0.06, 0.008, 0.11]}
          m={materials.trim}
          shadow={false}
        />
      ))}
    </>
  );
}

function BumperHardware({ materials, width }: BumperWidePieceProps) {
  return (
    <>
      {/* Face bolts */}
      {BUMPER_BOLT_XS.map((x) => (
        <Cyl
          key={`bolt-${x}`}
          p={[x, 0.06, BUMPER_FACE_Z - 0.002]}
          r={0.014}
          len={0.012}
          m={materials.chrome}
          rot={[Math.PI / 2, 0, 0]}
        />
      ))}
      {/* Rear reflectors at the bumper ends */}
      {SIDES.map((side) => (
        <Box
          key={`refl-${side}`}
          p={[side * (width / 2 - 0.03), 0.06, BUMPER_FACE_Z - 0.004]}
          s={[0.03, 0.1, 0.008]}
          m={materials.taillight}
          shadow={false}
        />
      ))}
      {/* Rear parking sensors */}
      {SONAR_XS.map((x) => (
        <Cyl
          key={`sonar-${x}`}
          p={[x, 0.04, BUMPER_FACE_Z - 0.004]}
          r={0.014}
          len={0.006}
          m={materials.dark}
          rot={[Math.PI / 2, 0, 0]}
          shadow={false}
        />
      ))}
    </>
  );
}

interface LicensePlateProps extends BumperPieceProps {
  plateMat: MeshStandardMaterial;
  plateLightMat: MeshStandardMaterial;
}

function LicensePlate({
  materials,
  plateMat,
  plateLightMat,
}: LicensePlateProps) {
  return (
    <>
      {/* Chrome frame */}
      <Box
        p={[0, 0.06, BUMPER_FACE_Z - 0.006]}
        s={[0.34, 0.15, 0.01]}
        m={materials.chrome}
        shadow={false}
      />
      {/* Plate */}
      <Box
        p={[0, 0.06, BUMPER_FACE_Z - 0.012]}
        s={[0.3, 0.11, 0.01]}
        m={plateMat}
        shadow={false}
      />
      {/* Plate illumination lights */}
      {SIDES.map((s) => (
        <Box
          key={`pl-${s}`}
          p={[s * 0.11, 0.135, BUMPER_FACE_Z - 0.006]}
          s={[0.04, 0.012, 0.02]}
          m={plateLightMat}
          shadow={false}
        />
      ))}
    </>
  );
}

function TowHooks({ materials }: BumperPieceProps) {
  return (
    <>
      {SIDES.map((side) => (
        <Box
          key={`th-${side}`}
          p={[side * 0.7, 0, PICKUP.rearZ - 0.26]}
          s={[0.06, 0.05, 0.08]}
          m={materials.dark}
        />
      ))}
    </>
  );
}

function HitchReceiver({ materials }: BumperPieceProps) {
  return (
    <>
      {/* Hitch box */}
      <Box
        p={[0, -0.035, PICKUP.rearZ - 0.2]}
        s={[0.2, 0.13, 0.18]}
        m={materials.dark}
      />
      {/* Receiver tube end */}
      <Box
        p={[0, -0.035, PICKUP.rearZ - 0.3]}
        s={[0.12, 0.07, 0.03]}
        m={materials.trim}
      />
      {/* Receiver opening */}
      <Box
        p={[0, -0.035, PICKUP.rearZ - 0.317]}
        s={[0.08, 0.045, 0.005]}
        m={materials.dark}
        shadow={false}
      />
    </>
  );
}

function ExhaustTip({ materials }: BumperPieceProps) {
  return (
    <>
      <Cyl
        p={[0.55, -0.02, PICKUP.rearZ - 0.24]}
        r={0.035}
        len={0.14}
        m={materials.chrome}
        rot={[Math.PI / 2, 0, 0]}
      />
      <Cyl
        p={[0.55, -0.02, PICKUP.rearZ - 0.315]}
        r={0.042}
        len={0.015}
        m={materials.chrome}
        rot={[Math.PI / 2, 0, 0]}
      />
    </>
  );
}

function TrailerConnector({ materials }: BumperPieceProps) {
  return (
    <>
      {/* Mounting bracket */}
      <Box
        p={[-0.35, 0.02, PICKUP.rearZ - 0.13]}
        s={[0.04, 0.02, 0.03]}
        m={materials.dark}
        shadow={false}
      />
      {/* Connector body */}
      <Box
        p={[-0.35, 0.005, PICKUP.rearZ - 0.13]}
        s={[0.06, 0.04, 0.05]}
        m={materials.dark}
      />
      {/* Connector faceplate */}
      <Box
        p={[-0.35, 0.005, PICKUP.rearZ - 0.16]}
        s={[0.04, 0.03, 0.008]}
        m={materials.trim}
        shadow={false}
      />
    </>
  );
}

interface RearBumperAssemblyProps {
  materials: PickupMaterials;
}

export function RearBumperAssembly({ materials }: RearBumperAssemblyProps) {
  const { width } = PICKUP_BED;

  const plateMat = useMemo(
    () => new MeshStandardMaterial({ color: "#bdb9a8", roughness: 0.6 }),
    [],
  );
  const plateLightMat = useMemo(
    () =>
      new MeshStandardMaterial({
        color: "#fff4cc",
        emissive: "#fff2b0",
        emissiveIntensity: 0.4,
        roughness: 0.4,
      }),
    [],
  );

  useEffect(
    () => () => {
      plateMat.dispose();
      plateLightMat.dispose();
    },
    [plateMat, plateLightMat],
  );

  return (
    <>
      <BumperShell materials={materials} width={width} />
      <BumperHardware materials={materials} width={width} />
      <LicensePlate
        materials={materials}
        plateMat={plateMat}
        plateLightMat={plateLightMat}
      />
      <TowHooks materials={materials} />
      <HitchReceiver materials={materials} />
      <ExhaustTip materials={materials} />
      <TrailerConnector materials={materials} />
    </>
  );
}