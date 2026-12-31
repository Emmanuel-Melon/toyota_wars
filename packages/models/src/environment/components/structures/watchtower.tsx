// packages/models/src/environment/components/structures/watchtower.tsx
import type { BufferGeometry, Material } from "three";
import { wallBatchUserData } from "./structure-assets";
import type { StructurePartProps } from "./structure.types";

type TowerMaterials = StructurePartProps["materials"];

type TowerLegsProps = {
  legs: readonly (readonly [number, number])[];
  legOffsetX: number;
  legOffsetZ: number;
  legSize: number;
  legHeight: number;
  woodMat: Material;
  unitBox: BufferGeometry;
};

type TowerDeckProps = {
  width: number;
  depth: number;
  legHeight: number;
  deckThickness: number;
  railingHeight: number;
  deckY: number;
  woodMat: Material;
  trimMat: Material;
  unitBox: BufferGeometry;
};

type TowerCabinAndRoofProps = {
  width: number;
  depth: number;
  cabinHeight: number;
  cabinY: number;
  roofY: number;
  materials: TowerMaterials;
  unitBox: BufferGeometry;
};

function TowerLegs({
  legs,
  legOffsetX,
  legOffsetZ,
  legSize,
  legHeight,
  woodMat,
  unitBox,
}: TowerLegsProps) {
  return (
    <>
      {/* Support legs */}
      {legs.map(([x, z], index) => (
        <mesh
          key={index}
          position={[x, legHeight / 2, z]}
          scale={[legSize, legHeight, legSize]}
          geometry={unitBox}
          material={woodMat}
          castShadow
          receiveShadow
        />
      ))}

      {/* Horizontal tie-beams mid-leg for structural realism */}
      <mesh
        position={[0, legHeight * 0.52, legOffsetZ]}
        scale={[legOffsetX * 2, legSize * 0.65, legSize * 0.65]}
        geometry={unitBox}
        material={woodMat}
        castShadow
      />
      <mesh
        position={[0, legHeight * 0.52, -legOffsetZ]}
        scale={[legOffsetX * 2, legSize * 0.65, legSize * 0.65]}
        geometry={unitBox}
        material={woodMat}
        castShadow
      />
    </>
  );
}

function TowerDeck({
  width,
  depth,
  legHeight,
  deckThickness,
  railingHeight,
  deckY,
  woodMat,
  trimMat,
  unitBox,
}: TowerDeckProps) {
  return (
    <>
      {/* Platform deck */}
      <mesh
        position={[0, deckY, 0]}
        scale={[width, deckThickness, depth]}
        geometry={unitBox}
        material={woodMat}
        castShadow
        receiveShadow
      />

      {/* Deck edge trim / low guardrail */}
      <mesh
        position={[
          0,
          legHeight + deckThickness + railingHeight / 2,
          depth / 2 - 0.05,
        ]}
        scale={[width, railingHeight, 0.08]}
        geometry={unitBox}
        material={trimMat}
        castShadow
      />
    </>
  );
}

function TowerCabinAndRoof({
  width,
  depth,
  cabinHeight,
  cabinY,
  roofY,
  materials,
  unitBox,
}: TowerCabinAndRoofProps) {
  return (
    <>
      {/* Cabin */}
      <mesh
        position={[0, cabinY, 0]}
        scale={[width * 0.72, cabinHeight, depth * 0.72]}
        geometry={unitBox}
        material={materials.wallMat}
        userData={wallBatchUserData(materials)}
        castShadow
        receiveShadow
      />

      {/* Roof cap */}
      <mesh
        position={[0, roofY, 0]}
        scale={[width + 0.44, 0.28, depth + 0.44]}
        geometry={unitBox}
        material={materials.roof}
        castShadow
        receiveShadow
      />
    </>
  );
}

export function Watchtower({
  structure,
  materials,
  unitBox,
  structurePack,
}: StructurePartProps) {
  const { width, depth, height } = structure;

  const glbWatchtower = structurePack?.meshes.Watchtower;
  if (structurePack && glbWatchtower) {
    return (
      <mesh
        geometry={glbWatchtower}
        material={structurePack.material}
        scale={[width / 4, height / 8, depth / 4]}
        castShadow
        receiveShadow
      />
    );
  }

  const legHeight = height * 0.58;
  const deckThickness = 0.22;
  const railingHeight = 0.55;
  const cabinHeight = Math.max(1.3, height - legHeight - deckThickness - 0.35);
  const legOffsetX = width * 0.36;
  const legOffsetZ = depth * 0.36;
  const legSize = Math.max(0.18, Math.min(width, depth) * 0.08);

  const legs: readonly (readonly [number, number])[] = [
    [-legOffsetX, -legOffsetZ],
    [legOffsetX, -legOffsetZ],
    [-legOffsetX, legOffsetZ],
    [legOffsetX, legOffsetZ],
  ];

  const deckY = legHeight + deckThickness / 2;
  const cabinY = legHeight + deckThickness + cabinHeight / 2;
  const roofY = legHeight + deckThickness + cabinHeight + 0.15;

  return (
    <group>
      <TowerLegs
        legs={legs}
        legOffsetX={legOffsetX}
        legOffsetZ={legOffsetZ}
        legSize={legSize}
        legHeight={legHeight}
        woodMat={materials.wood}
        unitBox={unitBox}
      />
      <TowerDeck
        width={width}
        depth={depth}
        legHeight={legHeight}
        deckThickness={deckThickness}
        railingHeight={railingHeight}
        deckY={deckY}
        woodMat={materials.wood}
        trimMat={materials.trim}
        unitBox={unitBox}
      />
      <TowerCabinAndRoof
        width={width}
        depth={depth}
        cabinHeight={cabinHeight}
        cabinY={cabinY}
        roofY={roofY}
        materials={materials}
        unitBox={unitBox}
      />
    </group>
  );
}
