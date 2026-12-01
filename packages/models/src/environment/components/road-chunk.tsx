// packages/models/src/environment/components/road-chunk.tsx
import { memo } from "react";
import type { BufferGeometry, Material } from "three";


type RoadChunkProps = {
  geometry: BufferGeometry;
  material: Material;
};

export const RoadChunk = memo(function RoadChunk({
  geometry,
  material,
}: RoadChunkProps) {
  return (
    <mesh
      geometry={geometry}
      material={material}
      renderOrder={1}
      receiveShadow
      castShadow={false}
    />
  );
});