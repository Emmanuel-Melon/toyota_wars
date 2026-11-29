import * as THREE from "three";

const X_AXIS = new THREE.Vector3(1, 0, 0);

/** Flat cloth strip following a curve, tapered, with a slight fold ripple. */
function createRibbon(points: THREE.Vector3[], width: number, segments = 28) {
  const curve = new THREE.CatmullRomCurve3(points);
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const edge = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const side = new THREE.Vector3().crossVectors(tangent, X_AXIS).normalize();
    const normal = new THREE.Vector3().crossVectors(side, tangent).normalize();
    p.addScaledVector(normal, Math.sin(t * Math.PI * 5) * 0.006 * t);
    const half = width * (1 - 0.3 * t) * 0.5;

    for (const s of [-1, 1]) {
      edge.copy(p).addScaledVector(side, half * s);
      pos.push(edge.x, edge.y, edge.z);
      uv.push(s < 0 ? 0 : 1, t);
    }
    if (i < segments) {
      const a = i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function createKadamolAssets() {
  const geo = {
    crown: new THREE.SphereGeometry(
      0.113,
      28,
      18,
      0,
      Math.PI * 2,
      0,
      Math.PI * 0.55,
    ),
    band: new THREE.TorusGeometry(0.108, 0.014, 10, 40),
    knot: new THREE.SphereGeometry(0.02, 12, 10),
    neckWrap: new THREE.TorusGeometry(0.058, 0.014, 8, 28),
    tail: createRibbon(
      [
        new THREE.Vector3(-0.06, 0.05, -0.09),
        new THREE.Vector3(-0.1, -0.02, -0.11),
        new THREE.Vector3(-0.125, -0.12, -0.1),
        new THREE.Vector3(-0.12, -0.24, -0.08),
      ],
      0.07,
    ),
  };

  const mat = {
    cloth: new THREE.MeshStandardMaterial({
      color: "#d6c8a6",
      roughness: 0.95,
      side: THREE.DoubleSide,
    }),
    clothShade: new THREE.MeshStandardMaterial({
      color: "#bfae88",
      roughness: 0.95,
      side: THREE.DoubleSide,
    }),
  };

  return { geo, mat };
}

export type KadamolAssets = ReturnType<typeof createKadamolAssets>;
