// packages/models/src/vehicle/components/wheels/suspension-arms.tsx
import { CylinderGeometry, MeshStandardMaterial } from "three";
import {
  STATIC_BATCH_COLOR,
  STATIC_BATCH_MATERIAL,
  StaticBatch,
} from "../../../static-batch";
import { Cyl } from "../primitives";
import { getPickupDetailMaterials } from "../pickup/pickup-detail-materials";
import { WHEEL_VISUAL } from "../../config/vehicle-visual.config";

type SuspensionArmsProps = {
  side: number;
  radius?: number;
};

type ControlArmProps = {
  side: number;
  armLength: number;
  radius: number;
};

type CoiloverStrutProps = {
  side: number;
  radius: number;
};

let armMats: {
  lower: MeshStandardMaterial;
  upper: MeshStandardMaterial;
  shaft: MeshStandardMaterial;
  spring: MeshStandardMaterial;
} | null = null;

function getArmMaterials() {
  if (armMats) return armMats;
  const detail = getPickupDetailMaterials();
  const make = (color: string, metalness: number, roughness: number) => {
    const mat = new MeshStandardMaterial({ color, metalness, roughness });
    mat.userData[STATIC_BATCH_COLOR] = color;
    mat.userData[STATIC_BATCH_MATERIAL] = detail.batchMetal;
    return mat;
  };
  armMats = {
    lower: make("#334155", 0.8, 0.4),
    upper: make("#475569", 0.8, 0.4),
    shaft: make("#94a3b8", 0.9, 0.2),
    spring: make("#cbd5e1", 0.4, 0.6),
  };
  return armMats;
}

const taperedCylinders = new Map<string, CylinderGeometry>();

function getTaperedCylinder(
  radiusTop: number,
  radiusBottom: number,
): CylinderGeometry {
  const key = `${radiusTop}:${radiusBottom}`;
  let geometry = taperedCylinders.get(key);
  if (!geometry) {
    geometry = new CylinderGeometry(radiusTop, radiusBottom, 1, 8);
    taperedCylinders.set(key, geometry);
  }
  return geometry;
}

function LowerControlArm({ side, armLength, radius }: ControlArmProps) {
  const { lower } = getArmMaterials();
  return (
    <mesh
      position={[-side * (armLength * 0.5), -radius * 0.35, 0]}
      rotation={[0, 0, -side * (Math.PI / 2 - 0.1)]}
      scale={[1, armLength, 1]}
      geometry={getTaperedCylinder(0.035, 0.04)}
      material={lower}
    />
  );
}

function UpperControlArm({ side, armLength, radius }: ControlArmProps) {
  const { upper } = getArmMaterials();
  return (
    <mesh
      position={[-side * (armLength * 0.42), radius * 0.25, 0]}
      rotation={[0, 0, -side * (Math.PI / 2 + 0.12)]}
      scale={[1, armLength * 0.85, 1]}
      geometry={getTaperedCylinder(0.025, 0.03)}
      material={upper}
    />
  );
}

function CoiloverStrut({ side, radius }: CoiloverStrutProps) {
  const { shaft, spring } = getArmMaterials();
  return (
    <group
      position={[-side * 0.22, radius * 0.15, 0]}
      rotation={[0, 0, side * 0.28]}
    >
      <Cyl
        p={[0, 0, 0]}
        r={0.025}
        len={radius * 0.95}
        segments={8}
        m={shaft}
        shadow={false}
      />
      <Cyl
        p={[0, 0.05, 0]}
        r={0.065}
        len={radius * 0.65}
        segments={10}
        m={spring}
        shadow={false}
      />
    </group>
  );
}

export function SuspensionArms({
  side,
  radius = WHEEL_VISUAL.radius,
}: SuspensionArmsProps) {
  const armLength = 0.55;

  return (
    <StaticBatch batchKey={`${side}:${radius}`}>
      <LowerControlArm side={side} armLength={armLength} radius={radius} />
      <UpperControlArm side={side} armLength={armLength} radius={radius} />
      <CoiloverStrut side={side} radius={radius} />
    </StaticBatch>
  );
}
