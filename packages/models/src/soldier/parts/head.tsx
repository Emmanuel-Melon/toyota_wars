import type { SoldierAssets } from "../soldier.assets";

const SIDES = [-1, 1] as const;

type Props = { assets: SoldierAssets };
type HeadAnatomyProps = {
  geo: SoldierAssets["geo"];
  mat: SoldierAssets["mat"];
};
type KadamolHeadgearProps = {
  kadamol: SoldierAssets["kadamol"];
};

function HeadAnatomy({ geo, mat }: HeadAnatomyProps) {
  return (
    <>
      <mesh
        scale={[0.95, 1.15, 1.05]}
        geometry={geo.skull}
        material={mat.skin}
        castShadow
      />
      <mesh
        position={[0, -0.07, 0.03]}
        geometry={geo.jaw}
        material={mat.skin}
        castShadow
      />
      <mesh
        position={[0, -0.02, 0.108]}
        geometry={geo.nose}
        material={mat.skin}
        castShadow
      />
      {SIDES.map((side) => (
        <group key={side}>
          <mesh
            position={[side * 0.098, -0.01, 0]}
            scale={[0.5, 1, 0.8]}
            geometry={geo.ear}
            material={mat.skin}
            castShadow
          />
          <mesh
            position={[side * 0.04, 0.02, 0.095]}
            geometry={geo.eye}
            material={mat.eye}
          />
        </group>
      ))}
    </>
  );
}

function KadamolHeadgear({ kadamol }: KadamolHeadgearProps) {
  return (
    <>
      {/* crown (front edge lifted to the brow so the eyes show) */}
      <mesh
        position={[0, 0.01, 0]}
        geometry={kadamol.geo.crown}
        material={kadamol.mat.cloth}
        castShadow
      />

      {/* headband at the brow */}
      <mesh
        position={[0, 0.05, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={kadamol.geo.band}
        material={kadamol.mat.trim}
        castShadow
      />

      {/* knot at the back */}
      <mesh
        position={[-0.075, 0.04, -0.09]}
        geometry={kadamol.geo.knot}
        material={kadamol.mat.shade}
        castShadow
      />

      {/* face + neck wrap (geometry is already in head-local space, so no transform) */}
      <mesh
        geometry={kadamol.geo.veil}
        material={kadamol.mat.veil}
        castShadow
      />
      <mesh
        position={[0, -0.19, -0.01]}
        rotation={[Math.PI / 2, 0, 0]}
        geometry={kadamol.geo.neckRoll}
        material={kadamol.mat.shade}
        castShadow
      />

      {/* loose tail */}
      <mesh
        geometry={kadamol.geo.tail}
        material={kadamol.mat.tail}
        castShadow
      />
    </>
  );
}

export function SoldierHead({ assets }: Props) {
  const { geo, mat, kadamol } = assets;

  return (
    <group position={[0, 0.6, -0.02]}>
      <mesh
        position={[0, 0.03, 0]}
        geometry={geo.neck}
        material={mat.skin}
        castShadow
      />

      <group position={[0, 0.2, 0.02]}>
        <HeadAnatomy geo={geo} mat={mat} />
        <KadamolHeadgear kadamol={kadamol} />
      </group>
    </group>
  );
}
