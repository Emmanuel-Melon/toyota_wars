import { MeshStandardMaterial } from "three";
import { StaticBatch } from "../../../static-batch";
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

const carcassMat = new MeshStandardMaterial({ color: "#181818", roughness: 0.95 });
const wireMat = new MeshStandardMaterial({
  color: "#111111",
  roughness: 1,
  wireframe: true,
});
const rimOuterMat = new MeshStandardMaterial({
  color: "#94a3b8",
  metalness: 0.7,
  roughness: 0.3,
});
const rimInnerMat = new MeshStandardMaterial({
  color: "#334155",
  metalness: 0.5,
  roughness: 0.5,
});
const spokeMat = new MeshStandardMaterial({
  color: "#64748b",
  metalness: 0.8,
  roughness: 0.3,
});
const hubMat = new MeshStandardMaterial({
  color: "#0f172a",
  metalness: 0.9,
  roughness: 0.2,
});

function TireCarcass({ radius, width }: TireCarcassProps) {
  return (
    <>
      <mesh rotation={[0, 0, Math.PI / 2]} material={carcassMat} castShadow>
        <cylinderGeometry args={[radius, radius, width, 24]} />
      </mesh>

      <mesh rotation={[0, 0, Math.PI / 2]} material={wireMat}>
        <cylinderGeometry
          args={[radius * 1.01, radius * 1.01, width * 0.7, 16]}
        />
      </mesh>
    </>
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
    <StaticBatch>
      <TireCarcass radius={radius} width={width} />
      <WheelRim radius={radius} width={width} />
      <WheelSpokes radius={radius} width={width} />
      <WheelHub radius={radius} width={width} />
    </StaticBatch>
  );
}
