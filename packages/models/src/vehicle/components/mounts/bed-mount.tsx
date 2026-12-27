// packages/models/src/vehicle/components/mounts/bed-mount.tsx
import { CylinderGeometry, MeshStandardMaterial } from "three";
import type { BedMountProps, V3 } from "../../types";
import { MuzzleAnchor } from "./muzzle-anchor";
import { Pedestal } from "./pedestal";

const ROCKET_POD_ROTATION: V3 = [-0.18, 0, 0];

let sharedRingGeometry: CylinderGeometry | null = null;
const ringMaterials = new Map<string, MeshStandardMaterial>();

function getRingGeometry(): CylinderGeometry {
  return (sharedRingGeometry ??= new CylinderGeometry(0.18, 0.18, 0.07, 14));
}

function getRingMaterial(color: string): MeshStandardMaterial {
  let material = ringMaterials.get(color);
  if (!material) {
    material = new MeshStandardMaterial({ color, roughness: 0.6 });
    ringMaterials.set(color, material);
  }
  return material;
}

export function BedMount({
  palette,
  mount,
  yawRef,
  pitchRef,
  slideRef,
  muzzleRef,
  muzzleZ,
  weapon,
  gunner,
  effects,
}: BedMountProps) {
  const ringGeometry = getRingGeometry();
  const ringMaterial = getRingMaterial(palette.accent);

  return (
    <>
      <Pedestal />

      <group ref={yawRef} position={[0, 0.78, 0]}>
        <mesh geometry={ringGeometry} material={ringMaterial} castShadow />

        <group ref={pitchRef} position={[0, 0.42, 0.15]}>
          <group ref={slideRef}>{weapon}</group>
          {gunner}
          <MuzzleAnchor
            muzzleRef={muzzleRef}
            muzzleZ={muzzleZ}
            rotation={mount === "rocketPod" ? ROCKET_POD_ROTATION : undefined}
          >
            {effects}
          </MuzzleAnchor>
        </group>
      </group>
    </>
  );
}
