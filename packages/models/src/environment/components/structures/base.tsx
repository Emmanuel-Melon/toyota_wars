// structures/base.tsx
import { useEffect, useMemo, useState } from "react";
import { STATIC_BATCH_NO_SHADOW, STATIC_BATCH_SKIP } from "../../../static-batch";
import { Box } from "./structure-box";
import { wallBatchUserData } from "./structure-assets";
import { getBaseLayout } from "./base-layout";
import {
  baseModelUrl,
  loadBaseGltf,
  type LoadedBaseModel,
} from "./base-gltf";
import { BASE_PART_COMPONENTS } from "./structure-parts";
import type { StructurePartProps } from "./structure.types";

const WALL_SEGMENT_LENGTH = 4;
const WALL_SEGMENT_HEIGHT = 2.2;
const WALL_SEGMENT_THICKNESS = 0.6;

export function Base({
  structure,
  materials,
  unitBox,
  structurePack,
}: StructurePartProps) {
  const preset = structure.preset;
  const [presetModel, setPresetModel] = useState<LoadedBaseModel | null>(null);

  useEffect(() => {
    let cancelled = false;
    setPresetModel(null);
    if (!preset) return undefined;

    loadBaseGltf(baseModelUrl(preset))
      .then((loaded) => {
        if (!cancelled) setPresetModel(loaded);
      })
      .catch(() => {
        if (!cancelled) setPresetModel(null);
      });

    return () => {
      cancelled = true;
    };
  }, [preset]);

  const layout = useMemo(() => getBaseLayout(structure), [structure]);
  const glbWall = structurePack?.meshes.Wall_Segment;

  // Render the Blender-assembled base preset as 1 single merged draw call
  // (skipped by StaticBatch since `loadBaseGltf` already merged every mesh).
  if (preset && presetModel) {
    return (
      <group
        name={`base-${structure.id}`}
        userData={{ [STATIC_BATCH_SKIP]: true }}
      >
        <mesh
          geometry={presetModel.geometry}
          material={presetModel.material}
          castShadow
          receiveShadow
          frustumCulled
        />
      </group>
    );
  }

  return (
    <group
      name={`base-${structure.id}`}
      userData={preset ? { [STATIC_BATCH_SKIP]: true } : undefined}
    >
      {layout.walls.map((wall) => {
        if (structurePack && glbWall) {
          const [wx, , wz] = wall.position;
          const [sx, sy, sz] = wall.size;
          const alongX = sx >= sz;
          const span = alongX ? sx : sz;
          const thickness = alongX ? sz : sx;
          const count = Math.max(1, Math.round(span / WALL_SEGMENT_LENGTH));
          const segLen = span / count;
          const scaleX = segLen / WALL_SEGMENT_LENGTH;
          const scaleY = sy / WALL_SEGMENT_HEIGHT;
          const scaleZ = thickness / WALL_SEGMENT_THICKNESS;

          return (
            <group key={wall.id}>
              {Array.from({ length: count }, (_, idx) => {
                const offset = -span / 2 + (idx + 0.5) * segLen;
                return (
                  <mesh
                    key={idx}
                    geometry={glbWall}
                    material={structurePack.material}
                    position={[
                      alongX ? wx + offset : wx,
                      0,
                      alongX ? wz : wz + offset,
                    ]}
                    rotation={[0, alongX ? 0 : Math.PI / 2, 0]}
                    scale={[scaleX, scaleY, scaleZ]}
                    castShadow
                    receiveShadow
                  />
                );
              })}
            </group>
          );
        }

        return (
          <Box
            key={wall.id}
            unitBox={unitBox}
            material={materials.wallMat}
            userData={wallBatchUserData(materials)}
            position={wall.position}
            size={wall.size}
          />
        );
      })}

      <Box
        unitBox={unitBox}
        material={materials.trim}
        userData={{ [STATIC_BATCH_NO_SHADOW]: true }}
        position={layout.motorPoolPad.position}
        size={layout.motorPoolPad.size}
      />

      {layout.parts.map((part) => {
        const Part = BASE_PART_COMPONENTS[part.structure];
        return (
          <group
            key={part.id}
            position={[part.position.x, part.position.y, part.position.z]}
            rotation={[0, part.yaw, 0]}
          >
            <Part
              structure={part}
              materials={materials}
              unitBox={unitBox}
              structurePack={structurePack}
            />
          </group>
        );
      })}
    </group>
  );
}
