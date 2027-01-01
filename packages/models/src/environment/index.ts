export * from "./types";
export * from "./chunks";
export * from "./geometry/rock/rock.core";
export * from "./geometry/road/road-chunk.core";
export * from "./textures/ground.texture";
export * from "./textures/road.texture";
export * from "./components/terrain-chunk";
export * from "./components/grass-patch-field";
export * from "./components/ground-clutter-field";
export * from "./components/arena-obstacles";
export * from "./components/rock-gltf";
export * from "./components/arena-structures";
export * from "./components/structures/structure-gltf";
export * from "./components/structures/base-gltf";
export * from "./components/pickups/pickup-gltf";
export { getStructureSlots } from "./components/structures/structure-slots";
export { slotToWorld } from "./components/structures/structure-transform";
export * from "./components/location-site";
export * from "./components/road-chunk";
export * from "./components/trees/tree-field";
export * from "./components/trees/tree-gltf";
export * from "./components/trees/tree-placement";
export * from "./components/trees/tree-species";
export * from "./components/trenches/trenches";
export * from "./components/trenches/trench-layout";
export * from "./systems";

import { disposeGroundTextures } from "./textures/ground.texture";
import { disposeRoadTextures } from "./textures/road.texture";

export function disposeEnvironmentTextures(): void {
  disposeGroundTextures();
  disposeRoadTextures();
}
