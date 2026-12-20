// structures/structure-box.tsx
import type { BoxGeometry, MeshStandardMaterial } from "three";

type BoxProps = {
  unitBox: BoxGeometry;
  material: MeshStandardMaterial;
  position: [number, number, number];
  size: [number, number, number];
  rotationY?: number;
  userData?: Record<string, unknown>;
};

export function Box({
  unitBox,
  material,
  position,
  size,
  rotationY = 0,
  userData,
}: BoxProps) {
  return (
    <mesh
      position={position}
      rotation={[0, rotationY, 0]}
      scale={size}
      geometry={unitBox}
      material={material}
      userData={userData}
      castShadow
      receiveShadow
    />
  );
}
