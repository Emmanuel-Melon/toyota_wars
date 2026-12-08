// packages/models/src/vehicle/components/parts/glass-panel.tsx
import type { GlassPanelVisualProps } from "../../types";
import type { GasketProps } from "./parts.types";
import { getPickupDetailMaterials } from "../pickup/pickup-detail-materials";

const zeroRotation: [number, number, number] = [0, 0, 0];

const SPOKES = [
  { a: 0.15, k: 1.0 },
  { a: 0.95, k: 0.75 },
  { a: 1.8, k: 0.95 },
  { a: 2.6, k: 0.6 },
  { a: 3.5, k: 1.0 },
  { a: 4.3, k: 0.7 },
  { a: 5.3, k: 0.85 },
] as const;
const RING_SEGMENTS = 8;
const LINE = 0.006;

interface CrackLineProps {
  y: number;
  z: number;
  a: number;
  len: number;
  thick: number;
  mat: GlassPanelVisualProps["crackMat"];
}

/** A line in the glass plane (YZ). `a` is the angle from +y toward +z. */
function CrackLine({ y, z, a, len, thick, mat }: CrackLineProps) {
  return (
    <mesh
      position={[0, y + (len / 2) * Math.cos(a), z + (len / 2) * Math.sin(a)]}
      rotation={[a, 0, 0]}
      material={mat}
    >
      <boxGeometry args={[thick, len, LINE]} />
    </mesh>
  );
}

interface GlassGasketFrameProps extends GasketProps {
  thickness: number;
  height: number;
  width: number;
}

function GlassGasketFrame({
  gasketMat,
  thickness,
  height,
  width,
}: GlassGasketFrameProps) {
  return (
    <>
      {/* Rubber gasket framing the pane */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh position={[0, (s * height) / 2, 0]} material={gasketMat}>
            <boxGeometry args={[thickness + 0.012, 0.022, width + 0.022]} />
          </mesh>
          <mesh position={[0, 0, (s * width) / 2]} material={gasketMat}>
            <boxGeometry args={[thickness + 0.012, height, 0.022]} />
          </mesh>
        </group>
      ))}
    </>
  );
}

interface GlassCrackPatternProps {
  height: number;
  width: number;
  crackThickness: number;
  crackMat: GlassPanelVisualProps["crackMat"];
}

function GlassCrackPattern({
  height,
  width,
  crackThickness,
  crackMat,
}: GlassCrackPatternProps) {
  // impact point, slightly off-center
  const y0 = height * 0.08;
  const z0 = -width * 0.12;
  const reach = Math.min(height, width) * 0.5;
  const ringR = reach * 0.22;
  const ringLen = 2 * ringR * Math.sin(Math.PI / RING_SEGMENTS);

  return (
    <group>
      {SPOKES.map(({ a, k }) => (
        <CrackLine
          key={a}
          y={y0}
          z={z0}
          a={a}
          len={reach * k}
          thick={crackThickness}
          mat={crackMat}
        />
      ))}
      {Array.from({ length: RING_SEGMENTS }, (_, i) => {
        const phi = (i / RING_SEGMENTS) * Math.PI * 2;
        // segment starts at the ring point and runs along the tangent
        const sy = y0 + ringR * Math.cos(phi);
        const sz = z0 + ringR * Math.sin(phi);
        return (
          <CrackLine
            key={i}
            y={sy}
            z={sz}
            a={phi + Math.PI / 2 + Math.PI / RING_SEGMENTS}
            len={ringLen}
            thick={crackThickness}
            mat={crackMat}
          />
        );
      })}
    </group>
  );
}

export function GlassPanelVisual({
  position,
  rotation = zeroRotation,
  size,
  glassMat,
  crackMat,
  cracked = false,
}: GlassPanelVisualProps) {
  const d = getPickupDetailMaterials();
  const [t, h, w] = size;
  const crackT = t + 0.006;

  return (
    <group position={position} rotation={rotation}>
      <mesh material={glassMat} castShadow={false}>
        <boxGeometry args={size} />
      </mesh>

      <GlassGasketFrame
        gasketMat={d.gasket}
        thickness={t}
        height={h}
        width={w}
      />

      {cracked && (
        <GlassCrackPattern
          height={h}
          width={w}
          crackThickness={crackT}
          crackMat={crackMat}
        />
      )}
    </group>
  );
}
