import type { V3 } from "../types";
import type { Material } from "three";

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

export function Box({ p, s, m, r, shadow = true }: BoxProps) {
  return (
    <mesh position={p} rotation={r} material={m} castShadow={shadow}>
      <boxGeometry args={s} />
    </mesh>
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
    <mesh position={p} rotation={rot} material={m} castShadow={shadow}>
      <cylinderGeometry args={[r, r, len, segments]} />
    </mesh>
  );
}

export function Sphere({ p, r, m, shadow = true }: SphereProps) {
  return (
    <mesh position={p} material={m} castShadow={shadow}>
      <sphereGeometry args={[r, 10, 8]} />
    </mesh>
  );
}

/** Hex-head bolt: a short 6-sided cylinder. Lays flat by default (axis = +Y). */
export function Bolt({ p, m, r = 0.011, h = 0.008, rot = [0, 0, 0] }: BoltProps) {
  return (
    <mesh position={p} rotation={rot} material={m} castShadow={false}>
      <cylinderGeometry args={[r, r, h, 6]} />
    </mesh>
  );
}