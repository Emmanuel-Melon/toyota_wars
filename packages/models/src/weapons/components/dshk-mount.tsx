// packages/models/src/weapons/components/dshk-mount.tsx
import { CylinderGeometry } from "three";
import { StaticBatch } from "../../static-batch";
import type { MountProps } from "../types";
import {
  getSharedWeaponMaterial,
  MountAccent,
  MountAmmoFeed,
  MountBasePlate,
  MountBody,
  MountDarkBox,
  MountRearGrips,
  useUnitBoxGeometry,
} from "./mount-shared";

let dshkGeometries: {
  barrel: CylinderGeometry;
  collar: CylinderGeometry;
  muzzleBrake: CylinderGeometry;
} | null = null;

function getDshkGeometries() {
  return (dshkGeometries ??= {
    // Subtle taper from breech (0.042) to forward barrel (0.032)
    barrel: new CylinderGeometry(0.032, 0.042, 1.48, 12),
    collar: new CylinderGeometry(0.046, 0.046, 0.07, 12),
    muzzleBrake: new CylinderGeometry(0.052, 0.046, 0.16, 12),
  });
}

export function DshkMount({ palette }: MountProps) {
  const unitBox = useUnitBoxGeometry();
  const geometries = getDshkGeometries();
  const barrelMat = getSharedWeaponMaterial("#202020", 0.42, 0.72);
  const collarMat = getSharedWeaponMaterial("#2b2b2b", 0.48, 0.65);
  const muzzleMat = getSharedWeaponMaterial("#181818", 0.46, 0.7);

  return (
    <StaticBatch batchKey={palette.accent}>
      <MountBasePlate size={[0.34, 0.1, 0.46]} />
      <MountAccent
        palette={palette}
        position={[0.27, -0.03, -0.04]}
        size={[0.2, 0.2, 0.26]}
      />
      <MountBody
        position={[0, 0, 0.45]}
        size={[0.18, 0.2, 0.7]}
        color="#2c2c2c"
        metalness={0.45}
      />
      {/* Trunnion / side cradle brackets */}
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          position={[side * 0.105, -0.02, 0.18]}
          scale={[0.03, 0.12, 0.18]}
          geometry={unitBox}
          material={collarMat}
          castShadow
        />
      ))}
      {/* Tapered barrel */}
      <mesh
        position={[0, 0, 1.05]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={geometries.barrel}
        material={barrelMat}
        castShadow
      />
      {/* Barrel retaining collar */}
      <mesh
        position={[0, 0, 0.84]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={geometries.collar}
        material={collarMat}
        castShadow
      />
      {/* Muzzle brake */}
      <mesh
        position={[0, 0, 1.78]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={geometries.muzzleBrake}
        material={muzzleMat}
        castShadow
      />
      <MountDarkBox position={[0, 0.15, 0.18]} size={[0.05, 0.08, 0.2]} />
      <MountRearGrips span={0.24} z={-0.42} armZ={-0.46} />
      <MountAmmoFeed
        from={[0.21, 0.01, 0.12]}
        to={[0.08, 0.03, 0.16]}
        links={4}
      />
    </StaticBatch>
  );
}
