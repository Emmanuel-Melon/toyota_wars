import {
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  type Material,
} from "three";
import type { V3 } from "../types";

type BoxProps = {
  p: V3;
  s: V3;
  m: Material;
  r?: V3;
  shadow?: boolean;
};

type CylProps = {
  p: V3;
  r: number;
  len: number;
  m: Material;
  rot?: V3;
  segments?: number;
  shadow?: boolean;
};

type SphereProps = {
  p: V3;
  r: number;
  m: Material;
  shadow?: boolean;
};

type BoltProps = {
  p: V3;
  m: Material;
  r?: number;
  h?: number;
  rot?: V3;
};

let unitBox: BoxGeometry | null = null;
let unitSphere: SphereGeometry | null = null;
const unitCylinders = new Map<number, CylinderGeometry>();

function getUnitBox(): BoxGeometry {
  return (unitBox ??= new BoxGeometry(1, 1, 1));
}

function getUnitSphere(): SphereGeometry {
  return (unitSphere ??= new SphereGeometry(1, 10, 8));
}

function getUnitCylinder(segments: number): CylinderGeometry {
  let geometry = unitCylinders.get(segments);
  if (!geometry) {
    geometry = new CylinderGeometry(1, 1, 1, segments);
    unitCylinders.set(segments, geometry);
  }
  return geometry;
}

export function Box({ p, s, m, r, shadow = true }: BoxProps) {
  return (
    <mesh
      position={p}
      rotation={r}
      scale={s}
      geometry={getUnitBox()}
      material={m}
      castShadow={shadow}
    />
  );
}

export function Cyl({
  p,
  r,
  len,
  m,
  rot = [0, 0, 0],
  segments = 10,
  shadow = true,
}: CylProps) {
  return (
    <mesh
      position={p}
      rotation={rot}
      scale={[r, len, r]}
      geometry={getUnitCylinder(segments)}
      material={m}
      castShadow={shadow}
    />
  );
}

export function Sphere({ p, r, m, shadow = true }: SphereProps) {
  return (
    <mesh
      position={p}
      scale={r}
      geometry={getUnitSphere()}
      material={m}
      castShadow={shadow}
    />
  );
}

/** Hex-head bolt: a short 6-sided cylinder. Lays flat by default (axis = +Y). */
export function Bolt({
  p,
  m,
  r = 0.011,
  h = 0.008,
  rot = [0, 0, 0],
}: BoltProps) {
  return (
    <mesh
      position={p}
      rotation={rot}
      scale={[r, h, r]}
      geometry={getUnitCylinder(6)}
      material={m}
      castShadow={false}
    />
  );
}
