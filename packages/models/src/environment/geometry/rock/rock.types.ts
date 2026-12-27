// packages/models/src/environment/geometry/rock/rock.types.ts
import type * as THREE from "three";

export type RockPlane = {
  normal: THREE.Vector3;
  distance: number;
};

export type RockVariantSeed = {
  seedMultiplier: number;
  seedOffset: number;
  noiseOffsetScale: number;
};