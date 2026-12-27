// packages/models/src/vehicle/components/wheels/wheel-hub.tsx
import { MeshStandardMaterial } from "three";
import {
  STATIC_BATCH_COLOR,
  STATIC_BATCH_MATERIAL,
  StaticBatch,
} from "../../../static-batch";
import { Box, Cyl } from "../primitives";
import { getPickupDetailMaterials } from "../pickup/pickup-detail-materials";
import { WHEEL_VISUAL } from "../../config/vehicle-visual.config";

type WheelHubProps = {
  radius?: number;
};

let hubMats: {
  rotor: MeshStandardMaterial;
  caliper: MeshStandardMaterial;
} | null = null;

function getHubMaterials() {
  if (hubMats) return hubMats;
  const detail = getPickupDetailMaterials();
  const rotor = new MeshStandardMaterial({
    color: "#2c2c2c",
    metalness: 0.8,
    roughness: 0.4,
  });
  rotor.userData[STATIC_BATCH_COLOR] = "#2c2c2c";
  rotor.userData[STATIC_BATCH_MATERIAL] = detail.batchMetal;

  const caliper = new MeshStandardMaterial({
    color: "#991b1b",
    roughness: 0.5,
  });
  caliper.userData[STATIC_BATCH_COLOR] = "#991b1b";
  caliper.userData[STATIC_BATCH_MATERIAL] = detail.batchMetal;

  hubMats = { rotor, caliper };
  return hubMats;
}

export function WheelHub({ radius = WHEEL_VISUAL.radius }: WheelHubProps) {
  const { rotor, caliper } = getHubMaterials();
  return (
    <StaticBatch batchKey={radius}>
      <Cyl
        p={[0, 0, 0]}
        rot={[0, 0, Math.PI / 2]}
        r={radius * 0.55}
        len={0.04}
        segments={12}
        m={rotor}
        shadow={false}
      />
      <Box
        p={[0, radius * 0.25, 0]}
        s={[0.08, 0.12, 0.16]}
        m={caliper}
        shadow={false}
      />
    </StaticBatch>
  );
}
