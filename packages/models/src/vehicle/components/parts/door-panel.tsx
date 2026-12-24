// packages/models/src/vehicle/components/parts/door-panel.tsx
import { StaticBatch } from "../../../static-batch";
import type { DoorPanelVisualProps } from "../../types";
import { getPickupDetailMaterials } from "../pickup/pickup-detail-materials";

const doorY = 0.76;

export function DoorPanelVisual({
  side,
  paintMat,
  chromeMat,
  darkMat,
  showNumber = false,
  numberTexture,
  numberColor = "#20261d",
}: DoorPanelVisualProps) {
  const d = getPickupDetailMaterials();
  const mirrorX = side * 0.15;
  const batchKey = `${side}:${paintMat.uuid}:${chromeMat.uuid}:${darkMat.uuid}:${showNumber}:${numberTexture?.uuid ?? ""}:${numberColor}`;

  return (
    <StaticBatch batchKey={batchKey}>
      {/* Outer skin */}
      <mesh material={paintMat} castShadow>
        <boxGeometry args={[0.045, 0.48, 0.86]} />
      </mesh>

      {/* Lower sill cladding */}
      <mesh position={[side * 0.0245, -0.205, 0]} material={darkMat}>
        <boxGeometry args={[0.008, 0.07, 0.85]} />
      </mesh>

      {/* Panel gaps: front, rear, bottom */}
      {[-0.425, 0.425].map((z) => (
        <mesh key={z} position={[side * 0.0235, 0, z]} material={darkMat}>
          <boxGeometry args={[0.008, 0.47, 0.01]} />
        </mesh>
      ))}
      <mesh position={[side * 0.0235, -0.235, 0]} material={darkMat}>
        <boxGeometry args={[0.008, 0.01, 0.86]} />
      </mesh>

      {/* Body creases */}
      <mesh position={[side * 0.025, 0.02, 0]} material={paintMat}>
        <boxGeometry args={[0.006, 0.012, 0.82]} />
      </mesh>
      <mesh position={[side * 0.0245, -0.13, 0]} material={darkMat}>
        <boxGeometry args={[0.004, 0.006, 0.8]} />
      </mesh>

      {/* Beltline weatherstrip + chrome trim under the window */}
      <mesh position={[0, 0.245, 0]} material={d.gasket}>
        <boxGeometry args={[0.05, 0.02, 0.88]} />
      </mesh>
      <mesh position={[side * 0.026, 0.232, 0]} material={chromeMat}>
        <boxGeometry args={[0.006, 0.01, 0.84]} />
      </mesh>

      {showNumber && numberTexture && (
        <mesh
          position={[side * 0.03, -0.06, -0.2]}
          rotation={[0, (side * Math.PI) / 2, 0]}
        >
          <planeGeometry args={[0.3, 0.16]} />
          <meshBasicMaterial
            map={numberTexture}
            color={numberColor}
            transparent
            alphaTest={0.08}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-2}
            toneMapped={false}
          />
        </mesh>
      )}

      {/* Handle: recessed pocket, chrome grip, lever, keyhole */}
      <mesh position={[side * 0.026, 0.17, -0.25]} material={darkMat}>
        <boxGeometry args={[0.012, 0.055, 0.22]} />
      </mesh>
      <mesh position={[side * 0.034, 0.168, -0.25]} material={chromeMat}>
        <boxGeometry args={[0.018, 0.022, 0.15]} />
      </mesh>
      <mesh position={[side * 0.034, 0.15, -0.325]} material={chromeMat}>
        <boxGeometry args={[0.018, 0.04, 0.012]} />
      </mesh>
      <mesh position={[side * 0.027, 0.115, -0.34]} material={d.gasket}>
        <boxGeometry args={[0.008, 0.022, 0.014]} />
      </mesh>

      {/* Inner door card, armrest, window crank */}
      <mesh position={[-side * 0.0285, -0.01, 0]} material={d.vinyl}>
        <boxGeometry args={[0.012, 0.4, 0.82]} />
      </mesh>
      <mesh position={[-side * 0.05, 0.05, -0.12]} material={d.seatBolster}>
        <boxGeometry args={[0.04, 0.035, 0.3]} />
      </mesh>
      <mesh position={[-side * 0.045, 0.12, 0.28]} material={chromeMat}>
        <boxGeometry args={[0.03, 0.012, 0.045]} />
      </mesh>

      {/* Side mirror: arm, housing, rim, glass on the rear face */}
      <mesh position={[side * 0.075, 0.2, 0.34]} material={darkMat} castShadow>
        <boxGeometry args={[0.1, 0.02, 0.03]} />
      </mesh>
      <mesh
        position={[side * 0.09, 0.15, 0.34]}
        rotation={[0, 0, side * 0.55]}
        material={darkMat}
      >
        <boxGeometry args={[0.012, 0.12, 0.022]} />
      </mesh>
      <mesh position={[mirrorX, 0.25, 0.33]} material={darkMat} castShadow>
        <boxGeometry args={[0.06, 0.11, 0.15]} />
      </mesh>
      <mesh position={[mirrorX, 0.25, 0.33 - 0.076]} material={d.gasket}>
        <boxGeometry args={[0.052, 0.1, 0.006]} />
      </mesh>
      <mesh position={[mirrorX, 0.25, 0.33 - 0.08]} material={chromeMat}>
        <boxGeometry args={[0.045, 0.09, 0.006]} />
      </mesh>
    </StaticBatch>
  );
}

export const PICKUP_DOOR_Y = doorY;
