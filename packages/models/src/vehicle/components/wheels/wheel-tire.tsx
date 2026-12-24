import { MeshStandardMaterial } from "three";
import {
  STATIC_BATCH_COLOR,
  STATIC_BATCH_MATERIAL,
  StaticBatch,
} from "../../../static-batch";
import { WHEEL_VISUAL } from "../../config/vehicle-visual.config";

type WheelTireProps = {
  radius?: number;
  width?: number;
};

type TireCarcassProps = {
  radius: number;
  width: number;
};

type WheelRimProps = {
  radius: number;
  width: number;
};

type WheelSpokesProps = {
  radius: number;
  width: number;
};

type WheelHubProps = {
  radius: number;
  width: number;
};

const spokeAngles = [0, Math.PI / 3, (2 * Math.PI) / 3];

const wheelMetalBatchMat = new MeshStandardMaterial({
  color: "#ffffff",
  vertexColors: true,
  metalness: 0.72,
  roughness: 0.32,
});

function taggedMetal(color: string, metalness: number, roughness: number) {
  const mat = new MeshStandardMaterial({ color, metalness, roughness });
  mat.userData[STATIC_BATCH_COLOR] = color;
  mat.userData[STATIC_BATCH_MATERIAL] = wheelMetalBatchMat;
  return mat;
}

const carcassMat = new MeshStandardMaterial({ color: "#181818", roughness: 0.95 });
const rimOuterMat = taggedMetal("#94a3b8", 0.7, 0.3);
const rimInnerMat = taggedMetal("#334155", 0.5, 0.5);
const spokeMat = taggedMetal("#64748b", 0.8, 0.3);
const hubMat = taggedMetal("#0f172a", 0.9, 0.2);

function TireCarcass({ radius, width }: TireCarcassProps) {
  return (
    <mesh rotation={[0, 0, Math.PI / 2]} material={carcassMat} castShadow>
      <cylinderGeometry args={[radius, radius, width, 20]} />
    </mesh>
  );
}

function WheelRim({ radius, width }: WheelRimProps) {
  return (
    <>
      <mesh rotation={[0, 0, Math.PI / 2]} material={rimOuterMat}>
        <cylinderGeometry
          args={[radius * 0.65, radius * 0.65, width * 0.85, 16]}
        />
      </mesh>

      <mesh rotation={[0, 0, Math.PI / 2]} material={rimInnerMat}>
        <cylinderGeometry
          args={[radius * 0.45, radius * 0.45, width * 0.9, 16]}
        />
      </mesh>
    </>
  );
}

function WheelSpokes({ radius, width }: WheelSpokesProps) {
  return (
    <>
      {spokeAngles.map((angle, index) => (
        <mesh
          key={index}
          rotation={[0, 0, angle]}
          material={spokeMat}
        >
          <boxGeometry args={[width * 0.9, radius * 0.9, 0.06]} />
        </mesh>
      ))}
    </>
  );
}

function WheelHub({ radius, width }: WheelHubProps) {
  return (
    <mesh rotation={[0, 0, Math.PI / 2]} material={hubMat}>
      <cylinderGeometry args={[radius * 0.2, radius * 0.2, width * 0.95, 12]} />
    </mesh>
  );
}

export function WheelTire({
  radius = WHEEL_VISUAL.radius,
  width = WHEEL_VISUAL.width,
}: WheelTireProps) {
  return (
    <StaticBatch batchKey={`${radius}:${width}`}>
      <TireCarcass radius={radius} width={width} />
      <WheelRim radius={radius} width={width} />
      <WheelSpokes radius={radius} width={width} />
      <WheelHub radius={radius} width={width} />
    </StaticBatch>
  );
}
