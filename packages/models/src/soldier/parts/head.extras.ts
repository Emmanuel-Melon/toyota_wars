import * as THREE from "three";

const X_AXIS = new THREE.Vector3(1, 0, 0);

/* ------------------------------------------------------------------ */
/* Style                                                               */
/* ------------------------------------------------------------------ */

export type KadamolPattern = "plain" | "stripes" | "check" | "diamond" | "bordered";

export interface KadamolStyle {
  pattern: KadamolPattern;
  /** Main cloth color */
  base: string;
  /** Pattern color (stripes, check lines, borders) */
  accent: string;
  /** Headband color. Defaults to the accent. */
  trim?: string;
}

export const DEFAULT_KADAMOL_STYLE: KadamolStyle = {
  pattern: "check",
  base: "#a8322d",
  accent: "#1b1b19",
};

export const KADAMOL_PRESETS: KadamolStyle[] = [
  { pattern: "check", base: "#a8322d", accent: "#1b1b19" }, // red, black check
  { pattern: "stripes", base: "#2f5d4a", accent: "#e0c25a" }, // green, gold stripes
  { pattern: "bordered", base: "#2a3f7a", accent: "#e8d9a0" }, // indigo, pale hems
  { pattern: "diamond", base: "#8a5a2b", accent: "#e3c27a" }, // brown, sand diamonds
  { pattern: "check", base: "#c9a44a", accent: "#3a2a12" }, // mustard, brown check
  { pattern: "stripes", base: "#1f1f1d", accent: "#b3322e" }, // black, red stripes
  { pattern: "diamond", base: "#4a5239", accent: "#d6c8a6" }, // olive, cream diamonds
];

/** Deterministic preset pick so each soldier keeps the same wrap (e.g. pass a spawn index or id hash). */
export function pickKadamolStyle(seed: number): KadamolStyle {
  const i = Math.abs(Math.floor(seed)) % KADAMOL_PRESETS.length;
  return { ...KADAMOL_PRESETS[i] };
}

/** Always returns keys in the same order, so JSON.stringify stays a stable cache key. */
export function resolveKadamolStyle(style?: Partial<KadamolStyle>): KadamolStyle {
  const s = { ...DEFAULT_KADAMOL_STYLE, ...style };
  return { pattern: s.pattern, base: s.base, accent: s.accent, trim: s.trim ?? s.accent };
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
  const g = new THREE.SphereGeometry(R, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55);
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
 * Open-ended cloth sleeve covering neck -> jaw -> mouth -> nose, stopping just under the eyes.
 * Coordinates are in the head's inner group space (skull center at the origin).
 */
function createFaceVeil() {
  // [radius, y] from the neck up to just below the eyes
  const profile: [number, number][] = [
    [0.078, -0.215],
    [0.082, -0.18],
    [0.095, -0.135],
    [0.118, -0.09],
    [0.128, -0.045],
    [0.135, -0.01],
    [0.131, 0.006],
  ];
  const g = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    32,
  );
  g.rotateY(Math.PI); // put the UV seam at the back of the head, not on the face
  g.scale(0.88, 1, 1); // narrower side to side so it hugs the jaw
  g.translate(0, 0, -0.005);
  g.computeVertexNormals();
  return g;
}

function createKadamolGeometry() {
  return {
    crown: createCrown(),
    band: new THREE.TorusGeometry(0.106, 0.013, 10, 40),
    knot: new THREE.SphereGeometry(0.02, 12, 10),
    veil: createFaceVeil(),
    // bunched scarf roll where the wrap meets the neck
    neckRoll: new THREE.TorusGeometry(0.082, 0.018, 8, 28),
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
}

let sharedGeo: ReturnType<typeof createKadamolGeometry> | null = null;

/* ------------------------------------------------------------------ */
/* Pattern textures                                                    */
/* ------------------------------------------------------------------ */

const TEX = 128;

type Repeat = { crown: [number, number]; veil: [number, number]; tail: [number, number] };

const REPEAT: Record<KadamolPattern, Repeat> = {
  plain: { crown: [1, 1], veil: [1, 1], tail: [1, 1] },
  stripes: { crown: [3, 1], veil: [3, 1], tail: [1, 1] },
  check: { crown: [3, 1], veil: [3, 1], tail: [1, 2] },
  diamond: { crown: [3, 1], veil: [3, 1], tail: [1, 2] },
  bordered: { crown: [1, 1], veil: [1, 1], tail: [1, 1] },
};

function drawPattern(style: KadamolStyle): HTMLCanvasElement | null {
  // No canvas during SSR: fall back to flat color.
  if (typeof document === "undefined" || style.pattern === "plain") return null;

  const c = document.createElement("canvas");
  c.width = c.height = TEX;
  const g = c.getContext("2d");
  if (!g) return null;

  g.fillStyle = style.base;
  g.fillRect(0, 0, TEX, TEX);
  g.fillStyle = style.accent;
  g.strokeStyle = style.accent;

  switch (style.pattern) {
    case "stripes":
      for (let x = 0; x < TEX; x += 64) {
        g.fillRect(x, 0, 26, TEX); // wide stripe
        g.fillRect(x + 36, 0, 8, TEX); // thin stripe
      }
      break;

    case "check":
      for (let i = 0; i < TEX; i += 64) {
        g.fillRect(i, 0, 14, TEX);
        g.fillRect(0, i, TEX, 14);
      }
      g.globalAlpha = 0.5;
      for (let i = 32; i < TEX; i += 64) {
        g.fillRect(i, 0, 6, TEX);
        g.fillRect(0, i, TEX, 6);
      }
      g.globalAlpha = 1;
      break;

    case "diamond":
      g.lineWidth = 9;
      for (let x = 0; x < TEX; x += 64) {
        for (let y = 0; y < TEX; y += 64) {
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
      g.fillRect(0, 0, TEX, 22);
      g.fillRect(0, TEX - 22, TEX, 22);
      g.fillRect(0, 34, TEX, 7);
      g.fillRect(0, TEX - 41, TEX, 7);
      break;
  }
  return c;
}

function makeCloth(
  canvas: HTMLCanvasElement | null,
  fallback: string,
  repeat: [number, number],
) {
  if (!canvas) {
    return new THREE.MeshStandardMaterial({
      color: fallback,
      roughness: 0.95,
      side: THREE.DoubleSide,
    });
  }
  // One texture per mesh so each can have its own repeat (they share the canvas).
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat[0], repeat[1]);
  map.anisotropy = 4;
  return new THREE.MeshStandardMaterial({
    map,
    color: "#dddddd", // slight darkening so bright scene lights don't blow the cloth out to white
    roughness: 0.95,
    side: THREE.DoubleSide,
  });
}

/* ------------------------------------------------------------------ */
/* Assets                                                              */
/* ------------------------------------------------------------------ */

function createKadamolMaterials(style: KadamolStyle) {
  const canvas = drawPattern(style);
  const r = REPEAT[style.pattern];
  const shade = new THREE.Color(style.base).multiplyScalar(0.82);

  return {
    cloth: makeCloth(canvas, style.base, r.crown),
    veil: makeCloth(canvas, style.base, r.veil),
    tail: makeCloth(canvas, style.base, r.tail),
    shade: new THREE.MeshStandardMaterial({
      color: shade,
      roughness: 0.95,
      side: THREE.DoubleSide,
    }),
    trim: new THREE.MeshStandardMaterial({
      color: style.trim ?? style.accent,
      roughness: 0.9,
      side: THREE.DoubleSide,
    }),
  };
}

export type KadamolAssets = {
  geo: ReturnType<typeof createKadamolGeometry>;
  mat: ReturnType<typeof createKadamolMaterials>;
};

const matCache = new Map<string, KadamolAssets["mat"]>();

export function getKadamolAssets(style?: Partial<KadamolStyle>): KadamolAssets {
  const geo = (sharedGeo ??= createKadamolGeometry());
  const resolved = resolveKadamolStyle(style);
  const key = JSON.stringify(resolved);
  let mat = matCache.get(key);
  if (!mat) {
    mat = createKadamolMaterials(resolved);
    matCache.set(key, mat);
  }
  return { geo, mat };
}