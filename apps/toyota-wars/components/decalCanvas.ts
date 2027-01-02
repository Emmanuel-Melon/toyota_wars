import * as THREE from "three";
import type { EmblemKind, StencilKind } from "./liveryConfig";

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Erode painted strokes with irregular scratches and dust flecks. */
function applyWeathering(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number): void {
  const rand = makeRng(seed);
  ctx.save();
  ctx.globalCompositeOperation = "destination-out";

  // Fine paint chips
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.18 + rand() * 0.45})`;
    ctx.beginPath();
    ctx.arc(rand() * w, rand() * h, 1 + rand() * 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Scuff lines across the paint
  ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    ctx.strokeStyle = `rgba(0,0,0,${0.15 + rand() * 0.35})`;
    const x = rand() * w;
    const y = rand() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 90, y + (rand() - 0.5) * 28);
    ctx.stroke();
  }
  ctx.restore();
}

function toTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function getPaintedTextTexture(
  text: string,
  color: string,
  width = 512,
  height = 192,
  seed = 1,
): THREE.CanvasTexture {
  const key = `text:${text}:${color}:${width}x${height}:${seed % 4}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  const rand = makeRng(seed);

  ctx.save();
  ctx.translate(width * 0.5, height * 0.52);
  ctx.rotate((rand() - 0.5) * 0.06); // slight hand-painted tilt
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Auto-fit font size to quad aspect ratio
  let fontSize = Math.floor(height * 0.62);
  const fontFamily = '"Aref Ruqaa", "Cairo", "Tahoma", sans-serif';
  ctx.font = `700 ${fontSize}px ${fontFamily}`;
  const measured = ctx.measureText(text).width;
  if (measured > width * 0.86) {
    fontSize = Math.max(24, Math.floor(fontSize * ((width * 0.86) / measured)));
    ctx.font = `700 ${fontSize}px ${fontFamily}`;
  }

  // Soft dark overspray / outline so pale paint stays readable on tan trucks
  ctx.lineWidth = Math.max(3, fontSize * 0.07);
  ctx.strokeStyle = "rgba(18, 18, 16, 0.45)";
  ctx.strokeText(text, 0, 0);

  // Double-pass fill for uneven brush thickness
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.92;
  ctx.fillText(text, 0, 0);
  ctx.globalAlpha = 0.35;
  ctx.fillText(text, 2, -1.5);
  ctx.restore();

  applyWeathering(ctx, width, height, seed + 17);

  const tex = toTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

export function getStencilTexture(
  kind: StencilKind,
  color: string,
  seed = 1,
): THREE.CanvasTexture {
  const key = `stencil:${kind}:${color}:${seed % 3}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineCap = "butt";

  if (kind === "crosshatch") {
    // Improvised white spray-paint hash grid (like reference photo #2)
    ctx.lineWidth = 14;
    for (const off of [84, 128, 172]) {
      ctx.beginPath();
      ctx.moveTo(42, off);
      ctx.lineTo(214, off);
      ctx.moveTo(off, 42);
      ctx.lineTo(off, 214);
      ctx.stroke();
    }
  } else if (kind === "chevron") {
    ctx.lineWidth = 24;
    ctx.beginPath();
    ctx.moveTo(44, 175);
    ctx.lineTo(128, 72);
    ctx.lineTo(212, 175);
    ctx.stroke();
  } else if (kind === "diag_stripes") {
    ctx.lineWidth = 22;
    for (const x of [-20, 48, 116]) {
      ctx.beginPath();
      ctx.moveTo(x, 230);
      ctx.lineTo(x + 150, 26);
      ctx.stroke();
    }
  } else if (kind === "slash_triple") {
    ctx.lineWidth = 18;
    for (const x of [64, 116, 168]) {
      ctx.beginPath();
      ctx.moveTo(x - 18, 210);
      ctx.lineTo(x + 26, 46);
      ctx.stroke();
    }
  }

  applyWeathering(ctx, size, size, seed + 31);
  const tex = toTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

export function getEmblemTexture(
  kind: EmblemKind,
  primary: string,
  accent: string,
  seed = 1,
): THREE.CanvasTexture {
  const key = `emblem:${kind}:${primary}:${accent}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.save();
  ctx.translate(128, 128);

  if (kind === "shield" || kind === "crossed_swords") {
    // Shield silhouette
    ctx.beginPath();
    ctx.moveTo(-76, -86);
    ctx.lineTo(76, -86);
    ctx.lineTo(76, 10);
    ctx.quadraticCurveTo(72, 74, 0, 104);
    ctx.quadraticCurveTo(-72, 74, -76, 10);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = primary;
    ctx.stroke();

    // Inner bar or X
    ctx.lineWidth = 12;
    ctx.beginPath();
    if (kind === "shield") {
      ctx.moveTo(-48, -12);
      ctx.lineTo(48, -12);
      ctx.moveTo(0, -58);
      ctx.lineTo(0, 56);
    } else {
      ctx.moveTo(-44, -44);
      ctx.lineTo(44, 44);
      ctx.moveTo(44, -44);
      ctx.lineTo(-44, 44);
    }
    ctx.stroke();
  } else {
    // Circular tactical roundel / badge
    ctx.beginPath();
    ctx.arc(0, 0, 92, 0, Math.PI * 2);
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = primary;
    ctx.stroke();

    ctx.fillStyle = primary;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();

    if (kind === "crescent_badge") {
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(16, -6, 38, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  applyWeathering(ctx, size, size, seed + 53);
  const tex = toTexture(canvas);
  textureCache.set(key, tex);
  return tex;
}

export function getScrimNetTexture(
  baseColor: string,
  dustColor: string,
  seed = 1,
): THREE.CanvasTexture {
  const key = `scrim:${baseColor}:${dustColor}:${seed % 3}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rand = makeRng(seed + 71);

  // Base dusty cloth fill
  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, size, size);

  // Mottled dust & darker shadow streaks across the scrim strips
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = i % 2 === 0 ? dustColor : "rgba(22, 24, 18, 0.55)";
    ctx.globalAlpha = 0.25 + rand() * 0.45;
    ctx.beginPath();
    ctx.ellipse(
      rand() * size,
      rand() * size,
      10 + rand() * 28,
      6 + rand() * 16,
      rand() * Math.PI,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  // Punch irregular camouflage scrim cutouts (tiling-friendly margins)
  ctx.globalCompositeOperation = "destination-out";
  for (let i = 0; i < 42; i++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 6 + rand() * 13;
    const ry = 4 + rand() * 8;
    const rot = (rand() - 0.5) * 1.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = "source-over";

  const tex = toTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  textureCache.set(key, tex);
  return tex;
}