// packages/models/src/vehicle/components/parts/door-panel.tsx
import { StaticBatch } from "../../../static-batch";
import type { DoorPanelVisualProps } from "../../types";
import { Box } from "../primitives";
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
      <Box p={[0, 0, 0]} s={[0.045, 0.48, 0.86]} m={paintMat} />

      {/* Lower sill cladding */}
      <Box
        p={[side * 0.0245, -0.205, 0]}
        s={[0.008, 0.07, 0.85]}
        m={darkMat}
        shadow={false}
      />

      {/* Panel gaps: front, rear, bottom */}
      {[-0.425, 0.425].map((z) => (
        <Box
          key={z}
          p={[side * 0.0235, 0, z]}
          s={[0.008, 0.47, 0.01]}
          m={darkMat}
          shadow={false}
        />
      ))}
      <Box
        p={[side * 0.0235, -0.235, 0]}
        s={[0.008, 0.01, 0.86]}
        m={darkMat}
        shadow={false}
      />

      {/* Body creases */}
      <Box
        p={[side * 0.025, 0.02, 0]}
        s={[0.006, 0.012, 0.82]}
        m={paintMat}
        shadow={false}
      />
      <Box
        p={[side * 0.0245, -0.13, 0]}
        s={[0.004, 0.006, 0.8]}
        m={darkMat}
        shadow={false}
      />

      {/* Beltline weatherstrip + chrome trim under the window */}
      <Box p={[0, 0.245, 0]} s={[0.05, 0.02, 0.88]} m={d.gasket} shadow={false} />
      <Box
        p={[side * 0.026, 0.232, 0]}
        s={[0.006, 0.01, 0.84]}
        m={chromeMat}
        shadow={false}
      />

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
      <Box
        p={[side * 0.026, 0.17, -0.25]}
        s={[0.012, 0.055, 0.22]}
        m={darkMat}
        shadow={false}
      />
      <Box
        p={[side * 0.034, 0.168, -0.25]}
        s={[0.018, 0.022, 0.15]}
        m={chromeMat}
        shadow={false}
      />
      <Box
        p={[side * 0.034, 0.15, -0.325]}
        s={[0.018, 0.04, 0.012]}
        m={chromeMat}
        shadow={false}
      />
      <Box
        p={[side * 0.027, 0.115, -0.34]}
        s={[0.008, 0.022, 0.014]}
        m={d.gasket}
        shadow={false}
      />

      {/* Inner door card, armrest, window crank */}
      <Box
        p={[-side * 0.0285, -0.01, 0]}
        s={[0.012, 0.4, 0.82]}
        m={d.vinyl}
        shadow={false}
      />
      <Box
        p={[-side * 0.05, 0.05, -0.12]}
        s={[0.04, 0.035, 0.3]}
        m={d.seatBolster}
        shadow={false}
      />
      <Box
        p={[-side * 0.045, 0.12, 0.28]}
        s={[0.03, 0.012, 0.045]}
        m={chromeMat}
        shadow={false}
      />

      {/* Side mirror: arm, housing, rim, glass on the rear face */}
      <Box p={[side * 0.075, 0.2, 0.34]} s={[0.1, 0.02, 0.03]} m={darkMat} />
      <Box
        p={[side * 0.09, 0.15, 0.34]}
        r={[0, 0, side * 0.55]}
        s={[0.012, 0.12, 0.022]}
        m={darkMat}
        shadow={false}
      />
      <Box p={[mirrorX, 0.25, 0.33]} s={[0.06, 0.11, 0.15]} m={darkMat} />
      <Box
        p={[mirrorX, 0.25, 0.33 - 0.076]}
        s={[0.052, 0.1, 0.006]}
        m={d.gasket}
        shadow={false}
      />
      <Box
        p={[mirrorX, 0.25, 0.33 - 0.08]}
        s={[0.045, 0.09, 0.006]}
        m={chromeMat}
        shadow={false}
      />
    </StaticBatch>
  );
}

export const PICKUP_DOOR_Y = doorY;
