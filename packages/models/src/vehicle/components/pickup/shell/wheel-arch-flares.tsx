// packages/models/src/vehicle/components/pickup/shell/wheel-arch-flares.tsx
import type { BufferGeometry, Material } from "three";
import { PICKUP_SHELL_CHASSIS } from "../pickup.config";

interface WheelArchFlaresProps {
  flare: BufferGeometry;
  darkMat: Material;
}

export function WheelArchFlares({ flare, darkMat }: WheelArchFlaresProps) {
  const { width, archCy, axles } = PICKUP_SHELL_CHASSIS;

  return (
    <>
      {axles.flatMap((z) =>
        [-1, 1].map((side) => (
          <mesh
            key={`${z}:${side}`}
            geometry={flare}
            material={darkMat}
            position={[side * (width / 2 + 0.01), archCy, z]}
          />
        )),
      )}
    </>
  );
}
