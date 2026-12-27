// packages/models/src/vehicle/components/mounts/pedestal.tsx
import { CylinderGeometry, MeshStandardMaterial } from "three";
import {
  STATIC_BATCH_COLOR,
  STATIC_BATCH_MATERIAL,
  StaticBatch,
} from "../../../static-batch";
import { getPickupDetailMaterials } from "../pickup/pickup-detail-materials";

let pedestalAssets: {
  baseGeometry: CylinderGeometry;
  postGeometry: CylinderGeometry;
  baseMaterial: MeshStandardMaterial;
  postMaterial: MeshStandardMaterial;
} | null = null;

function getPedestalAssets() {
  if (pedestalAssets) return pedestalAssets;
  const detail = getPickupDetailMaterials();

  const baseMaterial = new MeshStandardMaterial({
    color: "#1a1a1a",
    roughness: 0.9,
  });
  baseMaterial.userData[STATIC_BATCH_COLOR] = "#1a1a1a";
  baseMaterial.userData[STATIC_BATCH_MATERIAL] = detail.batchMatte;

  const postMaterial = new MeshStandardMaterial({
    color: "#222222",
    roughness: 0.7,
    metalness: 0.3,
  });
  postMaterial.userData[STATIC_BATCH_COLOR] = "#222222";
  postMaterial.userData[STATIC_BATCH_MATERIAL] = detail.batchMatte;

  pedestalAssets = {
    baseGeometry: new CylinderGeometry(0.24, 0.26, 0.04, 14),
    postGeometry: new CylinderGeometry(0.08, 0.1, 0.5, 10),
    baseMaterial,
    postMaterial,
  };
  return pedestalAssets;
}

export function Pedestal() {
  const { baseGeometry, postGeometry, baseMaterial, postMaterial } =
    getPedestalAssets();

  return (
    <StaticBatch batchKey="pedestal">
      <mesh
        position={[0, 0.02, 0]}
        geometry={baseGeometry}
        material={baseMaterial}
        castShadow
      />
      <mesh
        position={[0, 0.25, 0]}
        geometry={postGeometry}
        material={postMaterial}
        castShadow
      />
    </StaticBatch>
  );
}
