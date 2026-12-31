// packages/models/src/environment/components/arena-structures.tsx
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { StaticBatch } from "../../static-batch";
import { worldToChunk } from "../chunks";
import type { StructureVisual } from "../types";
import type { StructurePartProps } from "./structures/structure.types";
import { colorFor, useStructureAssets } from "./structures/structure-assets";
import { BASE_PART_COMPONENTS } from "./structures/structure-parts";
import { Base } from "./structures/base";
import {
  DEFAULT_STRUCTURES_MODEL_URL,
  loadStructurePackGltf,
  type LoadedStructurePack,
} from "./structures/structure-gltf";

const STRUCTURE_PARTS: Record<
  StructureVisual["structure"],
  ComponentType<StructurePartProps>
> = {
  ...BASE_PART_COMPONENTS,
  base: Base,
};

const STRUCTURE_CHUNK_SIZE = 240;

type ArenaStructuresProps = {
  structures: readonly StructureVisual[];
  focus?: { readonly x: number; readonly z: number };
  visibleRadius?: number;
  /** Path to the modular Blender outpost & checkpoint pack (`structures.glb`). */
  structuresModelUrl?: string;
};

type StructureChunk = {
  key: string;
  batchKey: string;
  structures: StructureVisual[];
};

export function ArenaStructures({
  structures,
  focus,
  visibleRadius,
  structuresModelUrl = DEFAULT_STRUCTURES_MODEL_URL,
}: ArenaStructuresProps) {
  const { unitBox, sharedAssets } = useStructureAssets();
  const [structurePack, setStructurePack] =
    useState<LoadedStructurePack | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStructurePack(null);
    if (!structuresModelUrl) return undefined;

    loadStructurePackGltf(structuresModelUrl)
      .then((loaded) => {
        if (!cancelled) setStructurePack(loaded);
      })
      .catch(() => {
        if (!cancelled) setStructurePack(null);
      });

    return () => {
      cancelled = true;
    };
  }, [structuresModelUrl]);

  const visibleChunks = useMemo(() => {
    const byKey = new Map<string, StructureChunk>();
    const radiusSq =
      focus && visibleRadius !== undefined ? (visibleRadius + 64) ** 2 : null;

    for (const structure of structures) {
      if (focus && radiusSq !== null) {
        const dx = structure.position.x - focus.x;
        const dz = structure.position.z - focus.z;
        if (dx * dx + dz * dz > radiusSq) continue;
      }

      const chunk = worldToChunk(
        structure.position.x,
        structure.position.z,
        STRUCTURE_CHUNK_SIZE,
      );
      const key = `${chunk.x}:${chunk.z}`;
      let entry = byKey.get(key);
      if (!entry) {
        entry = { key, batchKey: key, structures: [] };
        byKey.set(key, entry);
      }
      entry.structures.push(structure);
    }

    for (const entry of byKey.values()) {
      entry.batchKey = `${entry.key}:${entry.structures
        .map((structure) => structure.id)
        .join(",")}`;
    }

    return [...byKey.values()];
  }, [structures, focus?.x, focus?.z, visibleRadius]);

  const packKey = structurePack ? "glb" : "proc";

  return (
    <group name="arena-structures">
      {visibleChunks.map((chunk) => (
        <StaticBatch key={chunk.key} batchKey={`${chunk.batchKey}:${packKey}`}>
          <group>
            {chunk.structures.map((structure) => {
              const wallHex = colorFor(structure.id);
              const Part = STRUCTURE_PARTS[structure.structure];
              const materials = {
                wallColor: wallHex,
                wallMat: sharedAssets.wallMat,
                trim: sharedAssets.trimMat,
                roof: sharedAssets.roofMat,
                wood: sharedAssets.woodMat,
                sandbag: sharedAssets.sandbag,
                stripeRed: sharedAssets.stripeRed,
                stripeWhite: sharedAssets.stripeWhite,
              };

              return (
                <group
                  key={structure.id}
                  position={[
                    structure.position.x,
                    structure.position.y,
                    structure.position.z,
                  ]}
                  rotation={[0, structure.yaw, 0]}
                >
                  <Part
                    structure={structure}
                    materials={materials}
                    unitBox={unitBox}
                    structurePack={structurePack}
                  />
                </group>
              );
            })}
          </group>
        </StaticBatch>
      ))}
    </group>
  );
}
