"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  STATIC_BATCH_COLOR,
  STATIC_BATCH_MATERIAL,
} from "../../static-batch";
import { getPickupDetailMaterials } from "../components/pickup/pickup-detail-materials";
import type { VehicleMaterials, VehiclePalette } from "../types";
import { createVehiclePaintPattern } from "./paint-pattern";

type SharedVehicleMaterials = {
  dark: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  glassIntact: THREE.MeshStandardMaterial;
  glassWrecked: THREE.MeshStandardMaterial;
  glassCrack: THREE.MeshStandardMaterial;
  headlightOn: THREE.MeshStandardMaterial;
  headlightOff: THREE.MeshStandardMaterial;
  taillightOn: THREE.MeshStandardMaterial;
  taillightOff: THREE.MeshStandardMaterial;
};

let sharedCache: SharedVehicleMaterials | null = null;

function getSharedVehicleMaterials(): SharedVehicleMaterials {
  if (sharedCache) return sharedCache;
  const detail = getPickupDetailMaterials();
  const dark = new THREE.MeshStandardMaterial({
    color: "#151515",
    roughness: 0.9,
  });
  dark.userData[STATIC_BATCH_COLOR] = "#151515";
  dark.userData[STATIC_BATCH_MATERIAL] = detail.batchMatte;

  const chrome = new THREE.MeshStandardMaterial({
    color: "#b8bbbf",
    roughness: 0.25,
    metalness: 0.8,
  });
  chrome.userData[STATIC_BATCH_COLOR] = "#b8bbbf";
  chrome.userData[STATIC_BATCH_MATERIAL] = detail.batchMetal;

  sharedCache = {
    dark,
    chrome,
    glassIntact: new THREE.MeshStandardMaterial({
      color: "#1c2b33",
      roughness: 0.1,
      metalness: 0.6,
    }),
    glassWrecked: new THREE.MeshStandardMaterial({
      color: "#080808",
      roughness: 0.1,
      metalness: 0.6,
    }),
    glassCrack: new THREE.MeshStandardMaterial({
      color: "#d7f6ff",
      emissive: "#67d8ff",
      emissiveIntensity: 0.35,
      roughness: 0.2,
      transparent: true,
      opacity: 0.9,
    }),
    headlightOn: new THREE.MeshStandardMaterial({
      color: "#fff4cf",
      emissive: "#fff0b8",
      emissiveIntensity: 0.7,
    }),
    headlightOff: new THREE.MeshStandardMaterial({
      color: "#fff4cf",
      emissive: "#fff0b8",
      emissiveIntensity: 0,
    }),
    taillightOn: new THREE.MeshStandardMaterial({
      color: "#a01515",
      emissive: "#d01818",
      emissiveIntensity: 0.6,
    }),
    taillightOff: new THREE.MeshStandardMaterial({
      color: "#a01515",
      emissive: "#d01818",
      emissiveIntensity: 0,
    }),
  };
  return sharedCache;
}

export function useVehicleMaterials(
  palette: VehiclePalette,
  wrecked: boolean,
  seed: number,
): VehicleMaterials {
  const paintMap = useMemo(
    () => createVehiclePaintPattern(palette, seed),
    [palette.body, palette.cabin, palette.accent, seed],
  );

  const perVehicle = useMemo(() => {
    const detail = getPickupDetailMaterials();
    const trim = new THREE.MeshStandardMaterial({
      color: palette.accent,
      roughness: 0.7,
      metalness: 0.2,
    });
    trim.userData[STATIC_BATCH_COLOR] = palette.accent;
    trim.userData[STATIC_BATCH_MATERIAL] = detail.batchMatte;

    const cabin = new THREE.MeshStandardMaterial({
      color: palette.cabin,
      roughness: 0.85,
    });
    cabin.userData[STATIC_BATCH_COLOR] = palette.cabin;
    cabin.userData[STATIC_BATCH_MATERIAL] = detail.batchMatte;

    return {
      paint: new THREE.MeshStandardMaterial({
        map: paintMap,
        roughness: 0.5,
        metalness: 0.15,
      }),
      trim,
      cabin,
    };
  }, [paintMap, palette.accent, palette.cabin]);

  const materials = useMemo<VehicleMaterials>(() => {
    const shared = getSharedVehicleMaterials();
    return {
      ...perVehicle,
      dark: shared.dark,
      glass: wrecked ? shared.glassWrecked : shared.glassIntact,
      glassCrack: shared.glassCrack,
      chrome: shared.chrome,
      headlight: wrecked ? shared.headlightOff : shared.headlightOn,
      taillight: wrecked ? shared.taillightOff : shared.taillightOn,
    };
  }, [perVehicle, wrecked]);

  useEffect(
    () => () => {
      perVehicle.paint.dispose();
      perVehicle.trim.dispose();
      perVehicle.cabin.dispose();
    },
    [perVehicle],
  );

  useEffect(() => () => paintMap.dispose(), [paintMap]);

  return materials;
}
