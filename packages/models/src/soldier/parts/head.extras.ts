import * as THREE from "three";
import {
  STATIC_BATCH_COLOR,
  STATIC_BATCH_MATERIAL,
} from "../../static-batch";

const X_AXIS = new THREE.Vector3(1, 0, 0);
let sharedKadamolSolidBatchMat: THREE.MeshStandardMaterial | null = null;

function getKadamolSolidBatchMat(): THREE.MeshStandardMaterial {
  return (sharedKadamolSolidBatchMat ??= new THREE.MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    roughness: 0.93,
    side: THREE.DoubleSide,
  }));
}

/* ------------------------------------------------------------------ */
/* Style                                                               */
/* ------------------------------------------------------------------ */

export type KadamolPattern =
  "plain" | "stripes" | "check" | "diamond" | "bordered" | "camo";

export interface KadamolStyle {
  pattern: KadamolPattern;
  /** Main cloth color (for camo: the base layer) */
  base: string;
  /** Pattern color (stripes, check lines, borders). Also the headband color. */
  accent: string;
  /** Headband color. Defaults to the accent. */
  trim?: string;
  /** Camo only: three blob colors layered over the base */
  camo?: [string, string, string];
  /** Camo only: blob layout seed */
  seed?: number;
}

export const KADAMOL_PRESETS: KadamolStyle[] = [
  // Military camo
  {
    pattern: "camo",
    base: "#5b6b3a",
    accent: "#2d3320",
    camo: ["#3d4a26", "#7a6a3f", "#1e2216"],
    seed: 11,
  }, // woodland
  {
    pattern: "camo",
    base: "#2f5d3a",
    accent: "#142a1b",
    camo: ["#1f4028", "#6f9a55", "#0f1d14"],
    seed: 23,
  }, // jungle green
  {
    pattern: "camo",
    base: "#2f4a6e",
    accent: "#16233a",
    camo: ["#1f3352", "#5b7fa6", "#101a2b"],
    seed: 37,
  }, // navy blue
  {
    pattern: "camo",
    base: "#c2a878",
    accent: "#6b5a3a",
    camo: ["#a88c5c", "#8a7a4e", "#e0cfa0"],
    seed: 41,
  }, // desert
  {
    pattern: "camo",
    base: "#7a7d80",
    accent: "#2a2c2e",
    camo: ["#55585b", "#a3a6a8", "#2e3032"],
    seed: 53,
  }, // urban gray
  // Blues and greens
  { pattern: "check", base: "#2a4f9e", accent: "#e8e8e0" }, // blue and white check
  { pattern: "check", base: "#3f7a4a", accent: "#1b2a1e" }, // green and black check
  { pattern: "stripes", base: "#2f6b3f", accent: "#e0c25a" }, // green, gold stripes
  { pattern: "bordered", base: "#1f5f7a", accent: "#e8d9a0" }, // teal, pale hems
  { pattern: "diamond", base: "#1f2f5e", accent: "#9fb8d8" }, // navy, light blue diamonds
  { pattern: "stripes", base: "#3a5a8a", accent: "#d8d4c0" }, // slate blue, cream stripes
];

export const DEFAULT_KADAMOL_STYLE: KadamolStyle = KADAMOL_PRESETS[0];

/** Deterministic preset pick so each soldier keeps the same wrap (pass a spawn index or hashSeed(id)). */
export function pickKadamolStyle(seed: number): KadamolStyle {
  const i = Math.abs(Math.floor(seed)) % KADAMOL_PRESETS.length;
  return { ...KADAMOL_PRESETS[i] };
}

/** Random preset. Call once per soldier (useMemo / spawn time), never during render. */
export function randomKadamolStyle(
  rng: () => number = Math.random,
): KadamolStyle {
  return pickKadamolStyle(Math.floor(rng() * KADAMOL_PRESETS.length));
}

/** String id -> stable integer, for pickKadamolStyle(hashSeed(unit.id)). */
export function hashSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Always returns keys in the same order, so JSON.stringify stays a stable cache key. */
export function resolveKadamolStyle(
  style?: Partial<KadamolStyle>,
): KadamolStyle {
  const s = { ...DEFAULT_KADAMOL_STYLE, ...style };
  return {
    pattern: s.pattern,
    base: s.base,
    accent: s.accent,
    trim: s.trim ?? s.accent,
    camo: s.camo,
    seed: s.seed ?? 1,
  };
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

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

/**
 * Cap over the skull. The front edge is lifted to the brow so the eyes are
 * visible; the sides and back still reach down to the veil.
 */
function createCrown() {
  const R = 0.113;
  const g = new THREE.SphereGeometry(
    R,
    28,
    18,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.55,
  );
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const ang = Math.abs(Math.atan2(x, z)); // 0 = straight ahead (+z)
    const front = 1 - THREE.MathUtils.smoothstep(ang, 0.7, 1.4);
    const minY = THREE.MathUtils.lerp(-0.02, 0.03, front); // crown-local y

    if (y < minY) {
      y = minY;
      const ring = Math.sqrt(R * R - y * y);
      const s = ring / (Math.hypot(x, z) || 1);
      x *= s;
      z *= s;
      pos.setXYZ(i, x, y, z);
      nor.setXYZ(i, x / R, y / R, z / R); // stays on the sphere, so the normal is radial
    }
  }
  return g;
}

/**
 * Neck and chin scarf. Wraps the neck, passes under the chin and rises toward
 * the back of the head. The top edge sits just under the mouth at the front, so
 * the mouth and nose are uncovered. It is lower than the ears at the sides and
 * meets the crown's rim at the back.
 * Coordinates are in the head's inner group space (skull center at the origin).
 */
function createFaceVeil() {
  // [radius, y] from the neck up to the back of the head
  const profile: [number, number][] = [
    [0.078, -0.215],
    [0.082, -0.18],
    [0.092, -0.14],
    [0.104, -0.1],
    [0.118, -0.06],
    [0.128, -0.02],
    [0.13, 0.01],
  ];
  const radiusAt = (y: number) => {
    if (y <= profile[0][1]) return profile[0][0];
    for (let k = 1; k < profile.length; k++) {
      const [r1, y1] = profile[k];
      if (y <= y1) {
        const [r0, y0] = profile[k - 1];
        return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
      }
    }
    return profile[profile.length - 1][0];
  };

  const BOTTOM = -0.215;
  const FRONT_TOP = -0.1; // just under the mouth
  const BACK_TOP = 0.0;
  const SEGMENTS = 40;
  const RINGS = 6;

  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= SEGMENTS; i++) {
    const u = i / SEGMENTS;
    const theta = (u - 0.5) * Math.PI * 2; // 0 = front (+z); the UV seam is at the back
    const top = THREE.MathUtils.lerp(
      FRONT_TOP,
      BACK_TOP,
      THREE.MathUtils.smoothstep(Math.abs(theta), 0.6, 2.8),
    );
    for (let j = 0; j <= RINGS; j++) {
      const t = j / RINGS;
      const y = BOTTOM + (top - BOTTOM) * t;
      const r = radiusAt(y);
      pos.push(r * Math.sin(theta) * 0.88, y, r * Math.cos(theta) - 0.005);
      uv.push(u, t);
    }
  }
  for (let i = 0; i < SEGMENTS; i++) {
    for (let j = 0; j < RINGS; j++) {
      const a = i * (RINGS + 1) + j;
      const b = (i + 1) * (RINGS + 1) + j;
      const c = a + 1;
      const d = b + 1;
      idx.push(a, b, c, b, d, c);
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function scaleGeometryUv(
  geometry: THREE.BufferGeometry,
  repeat: readonly [number, number],
): THREE.BufferGeometry {
  if (repeat[0] === 1 && repeat[1] === 1) return geometry;
  const uv = geometry.attributes.uv as THREE.BufferAttribute | undefined;
  if (!uv) return geometry;
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, uv.getX(i) * repeat[0], uv.getY(i) * repeat[1]);
  }
  uv.needsUpdate = true;
  return geometry;
}

function createKadamolGeometry(repeat: Repeat) {
  return {
    crown: scaleGeometryUv(createCrown(), repeat.crown),
    band: new THREE.TorusGeometry(0.106, 0.013, 10, 40),
    knot: new THREE.SphereGeometry(0.02, 12, 10),
    veil: scaleGeometryUv(createFaceVeil(), repeat.veil),
    // bunched scarf roll where the wrap meets the neck
    neckRoll: new THREE.TorusGeometry(0.082, 0.018, 8, 28),
    tail: scaleGeometryUv(
      createRibbon(
        [
          new THREE.Vector3(-0.06, 0.05, -0.09),
          new THREE.Vector3(-0.1, -0.02, -0.11),
          new THREE.Vector3(-0.125, -0.12, -0.1),
          new THREE.Vector3(-0.12, -0.24, -0.08),
        ],
        0.07,
      ),
      repeat.tail,
    ),
  };
}

const geoCache = new Map<string, ReturnType<typeof createKadamolGeometry>>();

/* ------------------------------------------------------------------ */
/* Pattern textures                                                    */
/* ------------------------------------------------------------------ */

type Repeat = {
  crown: [number, number];
  veil: [number, number];
  tail: [number, number];
};

const REPEAT: Record<KadamolPattern, Repeat> = {
  plain: { crown: [1, 1], veil: [1, 1], tail: [1, 1] },
  stripes: { crown: [3, 1], veil: [3, 1], tail: [1, 1] },
  check: { crown: [3, 1], veil: [3, 1], tail: [1, 2] },
  diamond: { crown: [3, 1], veil: [3, 1], tail: [1, 2] },
  bordered: { crown: [1, 1], veil: [1, 1], tail: [1, 1] },
  camo: { crown: [2, 1], veil: [3, 1], tail: [1, 2] },
};

function mulberry32(seed: number) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Irregular blob, drawn at the 9 wrap offsets so the texture tiles seamlessly. */
function drawBlob(
  g: CanvasRenderingContext2D,
  rnd: () => number,
  S: number,
  cx: number,
  cy: number,
  r: number,
) {
  const n = 9;
  const stretch = 1.3 + rnd() * 0.9; // camo blobs run wider than tall
  const pts: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const rr = r * (0.55 + rnd() * 0.6);
    pts.push([Math.cos(a) * rr * stretch, Math.sin(a) * rr]);
  }
  for (const ox of [-S, 0, S]) {
    for (const oy of [-S, 0, S]) {
      g.beginPath();
      pts.forEach(([px, py], k) => {
        const x = cx + ox + px;
        const y = cy + oy + py;
        if (k === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.closePath();
      g.fill();
    }
  }
}

function drawPattern(style: KadamolStyle): HTMLCanvasElement | null {
  // No canvas during SSR: fall back to flat color.
  if (typeof document === "undefined" || style.pattern === "plain") return null;

  const S = style.pattern === "camo" ? 256 : 128;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d");
  if (!g) return null;

  g.fillStyle = style.base;
  g.fillRect(0, 0, S, S);
  g.fillStyle = style.accent;
  g.strokeStyle = style.accent;

  switch (style.pattern) {
    case "stripes":
      for (let x = 0; x < S; x += 64) {
        g.fillRect(x, 0, 26, S); // wide stripe
        g.fillRect(x + 36, 0, 8, S); // thin stripe
      }
      break;

    case "check":
      for (let i = 0; i < S; i += 64) {
        g.fillRect(i, 0, 14, S);
        g.fillRect(0, i, S, 14);
      }
      g.globalAlpha = 0.5;
      for (let i = 32; i < S; i += 64) {
        g.fillRect(i, 0, 6, S);
        g.fillRect(0, i, S, 6);
      }
      g.globalAlpha = 1;
      break;

    case "diamond":
      g.lineWidth = 9;
      for (let x = 0; x < S; x += 64) {
        for (let y = 0; y < S; y += 64) {
          const cx = x + 32;
          const cy = y + 32;
          g.beginPath();
          g.moveTo(cx, cy - 26);
          g.lineTo(cx + 26, cy);
          g.lineTo(cx, cy + 26);
          g.lineTo(cx - 26, cy);
          g.closePath();
          g.stroke();
          g.beginPath();
          g.arc(cx, cy, 7, 0, Math.PI * 2);
          g.fill();
        }
      }
      break;

    case "bordered":
      g.fillRect(0, 0, S, 22);
      g.fillRect(0, S - 22, S, 22);
      g.fillRect(0, 34, S, 7);
      g.fillRect(0, S - 41, S, 7);
      break;

    case "camo": {
      const rnd = mulberry32(style.seed ?? 1);
      const colors = style.camo ?? [style.accent, style.accent, style.accent];
      colors.forEach((col, layer) => {
        g.fillStyle = col;
        const count = layer === 0 ? 12 : 10;
        for (let k = 0; k < count; k++) {
          const r = S * (0.07 + rnd() * 0.12);
          drawBlob(g, rnd, S, rnd() * S, rnd() * S, r);
        }
      });
      break;
    }
  }
  return c;
}

function makeCloth(canvas: HTMLCanvasElement | null, fallback: string) {
  if (!canvas) {
    const plain = new THREE.MeshStandardMaterial({
      color: fallback,
      roughness: 0.95,
      side: THREE.DoubleSide,
    });
    plain.userData[STATIC_BATCH_COLOR] = fallback;
    plain.userData[STATIC_BATCH_MATERIAL] = getKadamolSolidBatchMat();
    return plain;
  }
  // UVs on crown/veil/tail already carry per-part repeat factors, so all three
  // share one CanvasTexture and one material (1 batched draw call instead of 3).
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({
    map,
    color: "#dddddd", // slight darkening so bright scene lights don't blow the cloth out
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
}

/* ------------------------------------------------------------------ */
/* Assets                                                              */
/* ------------------------------------------------------------------ */

function createKadamolMaterials(style: KadamolStyle) {
  const canvas = drawPattern(style);
  const shadeColor = new THREE.Color(style.base).multiplyScalar(0.82);
  const trimColor = style.trim ?? style.accent;
  const batchMat = getKadamolSolidBatchMat();

  const shade = new THREE.MeshStandardMaterial({
    color: shadeColor,
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
  shade.userData[STATIC_BATCH_COLOR] = `#${shadeColor.getHexString()}`;
  shade.userData[STATIC_BATCH_MATERIAL] = batchMat;

  const trim = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  trim.userData[STATIC_BATCH_COLOR] = trimColor;
  trim.userData[STATIC_BATCH_MATERIAL] = batchMat;

  const cloth = makeCloth(canvas, style.base);

  return {
    cloth,
    veil: cloth,
    tail: cloth,
    shade,
    trim,
  };
}

export type KadamolAssets = {
  geo: ReturnType<typeof createKadamolGeometry>;
  mat: ReturnType<typeof createKadamolMaterials>;
};

const matCache = new Map<string, KadamolAssets["mat"]>();

export function getKadamolAssets(style?: Partial<KadamolStyle>): KadamolAssets {
  const resolved = resolveKadamolStyle(style);
  const repeat = REPEAT[resolved.pattern];
  const geoKey = `${repeat.crown[0]},${repeat.crown[1]}|${repeat.veil[0]},${repeat.veil[1]}|${repeat.tail[0]},${repeat.tail[1]}`;
  let geo = geoCache.get(geoKey);
  if (!geo) {
    geo = createKadamolGeometry(repeat);
    geoCache.set(geoKey, geo);
  }
  const key = JSON.stringify(resolved);
  let mat = matCache.get(key);
  if (!mat) {
    mat = createKadamolMaterials(resolved);
    matCache.set(key, mat);
  }
  return { geo, mat };
}
