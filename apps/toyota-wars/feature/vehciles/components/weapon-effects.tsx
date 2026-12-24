// apps/toyota-wars/feature/vehciles/components/weapon-effects.tsx
"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { ConeGeometry, MeshBasicMaterial } from "three";
import type * as THREE from "three";
import { useVehicleRefs } from "@/store/vehicle/vehicle-selectors";

const MUZZLE_FLASH_GEOMETRY = new ConeGeometry(0.12, 0.3, 4);
const MUZZLE_FLASH_MATERIAL = new MeshBasicMaterial({
  color: "#fff4b8",
  transparent: true,
  opacity: 0.9,
});

export function WeaponEffects({
  barrelIndex = 0,
}: {
  barrelIndex?: number;
  light?: boolean;
}) {
  return (
    <group position={[0, 0, 0.1]}>
      {/* Procedural geometric muzzle flash burst (visible only when firing) */}
      <MuzzleFlashMesh barrelIndex={barrelIndex} />
    </group>
  );
}

function MuzzleFlashMesh({ barrelIndex }: { barrelIndex: number }) {
  const meshRef = useRef<THREE.Mesh>(null);
  const { recoilRef } = useVehicleRefs();

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const isFiring =
      recoilRef &&
      recoilRef.current.barrelIndex === barrelIndex &&
      recoilRef.current.barrel > 0.05;
    mesh.visible = !!isFiring;
    if (isFiring) {
      // Random scale twitch for organic flash look
      const scale = 0.8 + Math.random() * 0.5;
      mesh.scale.set(scale, scale, scale * 1.5);
      mesh.rotation.z = Math.random() * Math.PI * 2;
    }
  });

  return (
    <mesh
      ref={meshRef}
      visible={false}
      position={[0, 0, 0.1]}
      rotation={[Math.PI / 2, 0, 0]}
      geometry={MUZZLE_FLASH_GEOMETRY}
      material={MUZZLE_FLASH_MATERIAL}
    />
  );
}
