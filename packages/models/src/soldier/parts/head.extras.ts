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
  pattern: "plain",
  base: "#d6c8a6",
  accent: "#bfae88",
};

export const KADAMOL_PRESETS: KadamolStyle[] = [
  { pattern: "check", base: "#e8e2d0", accent: "#1c1c1a" }, // black/white shemagh
  { pattern: "check", base: "#e8e2d0", accent: "#a62b2b" }, // red/white shemagh
  { pattern: "stripes", base: "#cdb78a", accent: "#5a4630" }, // desert tan, brown stripes
  { pattern: "bordered", base: "#2f3f6b", accent: "#d9d2b8" }, // indigo, pale hems
  { pattern: "diamond", base: "#c9bd9a", accent: "#4a5239" }, // sand, olive diamonds
  { pattern: "bordered", base: "#d6c8a6", accent: "#7a2e2e", trim: "#7a2e2e" }, // cream, maroon hems
  { pattern: "plain", base: "#1d1d1b", accent: "#3a3a36" }, // black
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

let sharedGeo: ReturnType<typeof createKadamolGeometry> | null = null;

function createKadamolGeometry() {
  return {
    crown: new THREE.SphereGeometry(0.113, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.55),
    band: new THREE.TorusGeometry(0.108, 0.014, 10, 40),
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

/* ------------------------------------------------------------------ */
/* Pattern textures                                                    */
/* ------------------------------------------------------------------ */

const TEX = 128;

type Repeat = { crown: [number, number]; veil: [number, number]; tail: [number, number] };

const REPEAT: Record<KadamolPattern, Repeat> = {
  plain: { crown: [1, 1], veil: [1, 1], tail: [1, 1] },
  stripes: { crown: [4, 1], veil: [4, 1], tail: [1, 1] },
  check: { crown: [5, 3], veil: [5, 2], tail: [1, 3] },
  diamond: { crown: [5, 3], veil: [5, 2], tail: [1, 3] },
  bordered: { crown: [1, 1], veil: [1, 1], tail: [1, 1] },
};

function drawPattern(style: KadamolStyle): HTMLCanvasElement | null {
  // Safe under SSR (React Router v7): no canvas on the server, fall back to flat color.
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
        g.fillRect(x, 0, 10, TEX);
        g.fillRect(x + 18, 0, 4, TEX);
      }
      break;

    case "check":
      for (let i = 0; i < TEX; i += 32) {
        g.fillRect(i, 0, 5, TEX);
        g.fillRect(0, i, TEX, 5);
      }
      g.globalAlpha = 0.45;
      for (let i = 16; i < TEX; i += 32) {
        g.fillRect(i, 0, 2, TEX);
        g.fillRect(0, i, TEX, 2);
      }
      g.globalAlpha = 1;
      break;

    case "diamond":
      g.lineWidth = 5;
      for (let x = 0; x < TEX; x += 64) {
        for (let y = 0; y < TEX; y += 64) {
          const cx = x + 32;
          const cy = y + 32;
          g.beginPath();
          g.moveTo(cx, cy - 24);
          g.lineTo(cx + 24, cy);
          g.lineTo(cx, cy + 24);
          g.lineTo(cx - 24, cy);
          g.closePath();
          g.stroke();
          g.beginPath();
          g.arc(cx, cy, 4, 0, Math.PI * 2);
          g.fill();
        }
      }
      break;

    case "bordered":
      g.fillRect(0, 0, TEX, 14);
      g.fillRect(0, TEX - 14, TEX, 14);
      g.fillRect(0, 22, TEX, 4);
      g.fillRect(0, TEX - 26, TEX, 4);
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
  return new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide });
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
    shade: new THREE.MeshStandardMaterial({ color: shade, roughness: 0.95, side: THREE.DoubleSide }),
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