// apps/toyota-wars/feature/vehciles/components/weapon-effects.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TIME_OF_DAY } from "@toyota/missions";
import { useVehicleRefs } from "@/store/vehicle/vehicle-selectors";
import { useMission } from "@/store/missions/mission-selectors";

const FLASH_DURATION_SEC = 0.045;
const HDR_FLASH_DAY = new THREE.Color(3.5, 2.2, 1.0);
const HDR_FLASH_NIGHT = new THREE.Color(4.4, 2.6, 1.15);

type SharedFlashAssets = {
  bladeGeo: THREE.PlaneGeometry;
  coreGeo: THREE.PlaneGeometry;
  materialDay: THREE.MeshBasicMaterial;
  materialNight: THREE.MeshBasicMaterial;
};

let sharedAssets: SharedFlashAssets | null = null;

function createFlashTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Soft radial flame gradient (white-hot core -> amber -> fiery orange -> transparent)
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  grad.addColorStop(0.0, "rgba(255, 255, 240, 1.0)");
  grad.addColorStop(0.25, "rgba(255, 190, 60, 0.9)");
  grad.addColorStop(0.6, "rgba(255, 80, 10, 0.35)");
  grad.addColorStop(1.0, "rgba(0, 0, 0, 0.0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function getSharedFlashAssets(): SharedFlashAssets {
  if (sharedAssets) return sharedAssets;

  const map = createFlashTexture();

  // Two crossed elongated planes extending along +Z (matching GLB barrel direction)
  const bladeGeo = new THREE.PlaneGeometry(0.45, 1.1);
  bladeGeo.rotateX(Math.PI / 2);
  bladeGeo.translate(0, 0, 0.5);

  // Front-facing star core perpendicular to barrel axis (+Z)
  const coreGeo = new THREE.PlaneGeometry(0.55, 0.55);
  coreGeo.translate(0, 0, 0.08);

  const makeMaterial = (color: THREE.Color) =>
    new THREE.MeshBasicMaterial({
      map,
      color,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });

  sharedAssets = {
    bladeGeo,
    coreGeo,
    materialDay: makeMaterial(HDR_FLASH_DAY),
    materialNight: makeMaterial(HDR_FLASH_NIGHT),
  };
  return sharedAssets;
}

export function WeaponEffects({
  barrelIndex = 0,
}: {
  barrelIndex?: number;
  light?: boolean;
}) {
  return (
    <group position={[0, 0, 0.04]}>
      <MuzzleFlashStar barrelIndex={barrelIndex} />
    </group>
  );
}

/**
 * Smooth 3D crossed-plane HDR muzzle flash star anchored to each barrel tip.
 * Exceeds 1.0 luminance (`toneMapped: false`) so `UnrealBloomPass` blooms only
 * the flash without washing out desert terrain.
 */
function MuzzleFlashStar({ barrelIndex }: { barrelIndex: number }) {
  const groupRef = useRef<THREE.Group>(null);
  const timerRef = useRef(0);
  const lastShotCountRef = useRef(0);
  const { recoilRef } = useVehicleRefs();
  const { mission } = useMission();
  const isNight = mission?.timeOfDay === TIME_OF_DAY.NIGHT;

  const assets = useMemo(() => getSharedFlashAssets(), []);
  const material = isNight ? assets.materialNight : assets.materialDay;

  useEffect(() => {
    timerRef.current = 0;
    lastShotCountRef.current = recoilRef?.current.shotCount ?? 0;
    if (groupRef.current) groupRef.current.visible = false;
  }, [barrelIndex, recoilRef]);

  useFrame((_, rawDelta) => {
    const group = groupRef.current;
    if (!group) return;

    const dt = Math.min(rawDelta, 0.05);
    const recoil = recoilRef?.current;

    // Trigger a crisp 45 ms randomized flash pulse on every shot fired from this barrel
    if (recoil && recoil.shotCount !== lastShotCountRef.current) {
      lastShotCountRef.current = recoil.shotCount;
      if (recoil.barrelIndex === barrelIndex) {
        timerRef.current = FLASH_DURATION_SEC;
        group.rotation.z = Math.random() * Math.PI * 2;
        const base = isNight ? 1.0 : 0.8;
        const s = base + Math.random() * 0.5;
        group.scale.set(s, s, s * (0.95 + Math.random() * 0.35));
      }
    }

    if (timerRef.current > 0) {
      timerRef.current = Math.max(0, timerRef.current - dt);
      group.visible = timerRef.current > 0;
    } else {
      group.visible = false;
    }
  });

  return (
    <group ref={groupRef} visible={false}>
      <mesh
        geometry={assets.bladeGeo}
        material={material}
        frustumCulled={false}
      />
      <mesh
        geometry={assets.bladeGeo}
        material={material}
        rotation={[0, 0, Math.PI / 2]}
        frustumCulled={false}
      />
      <mesh
        geometry={assets.coreGeo}
        material={material}
        frustumCulled={false}
      />
    </group>
  );
}
