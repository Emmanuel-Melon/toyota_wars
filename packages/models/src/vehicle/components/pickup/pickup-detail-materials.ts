// packages/models/src/vehicle/components/pickup/pickup-detail-materials.ts
import { BackSide, MeshStandardMaterial } from "three";
import {
  STATIC_BATCH_COLOR,
  STATIC_BATCH_MATERIAL,
} from "../../../static-batch";

function create() {
  const batchMatte = new MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.04,
  });
  const batchMetal = new MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    roughness: 0.45,
    metalness: 0.68,
  });

  const std = (color: string, roughness: number, metalness = 0) => {
    const mat = new MeshStandardMaterial({ color, roughness, metalness });
    mat.userData[STATIC_BATCH_COLOR] = color;
    mat.userData[STATIC_BATCH_MATERIAL] =
      metalness >= 0.4 ? batchMetal : batchMatte;
    return mat;
  };

  return {
    // Shared vertex-colored batch targets used by StaticBatch
    batchMatte,
    batchMetal,
    // cab
    cabInner: new MeshStandardMaterial({
      color: "#2b2a25",
      roughness: 0.9,
      side: BackSide,
    }),
    seatFabric: std("#b9a67f", 0.9),
    seatBolster: std("#8f7f5e", 0.9),
    vinyl: std("#25241f", 0.75),
    rubber: std("#141413", 0.95),
    steel: std("#3a3a36", 0.5, 0.6),
    gaugeFace: std("#0d0d0b", 0.4),
    gaugeRing: std("#7a7a74", 0.35, 0.8),
    needle: std("#c0392b", 0.5),
    // exterior
    gasket: std("#0e0e0d", 0.95),
    plate: std("#d9d4c0", 0.7),
    reflector: std("#b8b8b0", 0.2, 0.9),
    amber: new MeshStandardMaterial({
      color: "#d98a1f",
      emissive: "#d98a1f",
      emissiveIntensity: 0.25,
      roughness: 0.4,
    }),
    // underbody
    leaf: std("#25241f", 0.6, 0.6),
    exhaust: std("#4a4743", 0.55, 0.7),
  };
}

export type PickupDetailMaterials = ReturnType<typeof create>;

let cache: PickupDetailMaterials | null = null;

/** Shared across every pickup instance, so nothing to dispose per vehicle. */
export function getPickupDetailMaterials(): PickupDetailMaterials {
  return (cache ??= create());
}
