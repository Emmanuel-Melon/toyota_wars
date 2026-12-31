// packages/models/src/environment/components/trees/tree-species.ts
type SpeciesDef = {
  weight: number;
  minScale: number;
  maxScale: number;
  trunkRadius: number;
};

const acacia = (): SpeciesDef => ({
  weight: 1.2,
  minScale: 0.9,
  maxScale: 1.6,
  trunkRadius: 0.3,
});

const shade = (): SpeciesDef => ({
  weight: 1,
  minScale: 0.8,
  maxScale: 1.3,
  trunkRadius: 0.38,
});

/**
 * All 5 tree species rendered from the Blender `trees.glb` pack
 * (`Acacia_A/B/C` + `Shade_A/B`). Trunk radii & scales are shared with
 * `createTreeObstacles` so colliders match rendered trunks exactly.
 */
export const TREE_SPECIES = {
  acaciaA: acacia(),
  acaciaB: acacia(),
  acaciaC: acacia(),
  shadeA: shade(),
  shadeB: shade(),
} as const satisfies Record<string, SpeciesDef>;

export type TreeSpeciesId = keyof typeof TREE_SPECIES;
export const TREE_SPECIES_IDS = Object.keys(TREE_SPECIES) as TreeSpeciesId[];
