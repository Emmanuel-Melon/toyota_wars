// packages/models/src/environment/geometry/tree/tree.types.ts
import type * as THREE from "three";

export type Vec3 = [number, number, number];
export type Ellipsoid = { center: Vec3; radii: Vec3 };
export type Cluster = Ellipsoid & { cards: number };

export type TreeGeometry = {
  trunk: THREE.BufferGeometry;
  canopy: THREE.BufferGeometry;
};

export type TreeKind = "acacia" | "shade";
export type TreeCacheKey = `${TreeKind}:${number}`;

export type TubeOptions = {
  points: Vec3[];
  radiusAt: (t: number) => number;
  tubular?: number;
  radial?: number;
  gnarl?: number;
  phase?: number;
  vPerUnit?: number;
};

export type CanopyOptions = {
  size: [number, number];
  flatness: number;
};