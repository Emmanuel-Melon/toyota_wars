// apps/toyota-wars/feature/map/drawBaseLayers.ts
import type { Faction, Knowledge, MapLocation } from "./types";

export const WORLD = 1000;

export interface BaseLayerInput {
  locations: MapLocation[];
  factions: Record<string, Faction>;
  knowledge: Record<string, Knowledge>;
  fog: boolean;
  /** Optional hand-made parchment. A procedural one is used when absent. */
  parchment?: CanvasImageSource | null;
}

/** World units cleared in the fog around a location, by how well it is known. */
const REVEAL_RADIUS = { rumored: 70, known: 120, confirmed: 160 } as const;

/** World units covered by a control zone, by category. */
const ZONE_RADIUS: Partial<Record<MapLocation["category"], number>> = {
  settlement: 95,
  installation: 70,
};

export function hexToRgba(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const full =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let noiseTile: HTMLCanvasElement | null = null;
function getNoiseTile(): HTMLCanvasElement {
  if (noiseTile) return noiseTile;
  const size = 256;
  const tile = document.createElement("canvas");
  tile.width = tile.height = size;
  const ctx = tile.getContext("2d")!;
  const img = ctx.createImageData(size, size);
  const rand = mulberry32(1987);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 205 + rand() * 50;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  noiseTile = tile;
  return tile;
}

function drawParchment(
  ctx: CanvasRenderingContext2D,
  image?: CanvasImageSource | null,
) {
  if (image) {
    ctx.drawImage(image, 0, 0, WORLD, WORLD);
    return;
  }
  ctx.fillStyle = "#d6c39a";
  ctx.fillRect(0, 0, WORLD, WORLD);

  // Paper grain, drawn in device pixels so it stays fine at any resolution.
  const canvas = ctx.canvas;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "multiply";
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = ctx.createPattern(getNoiseTile(), "repeat")!;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.restore();

  // Sun-darkened edges.
  const vignette = ctx.createRadialGradient(500, 500, 330, 500, 500, 760);
  vignette.addColorStop(0, "rgba(90, 58, 24, 0)");
  vignette.addColorStop(1, "rgba(90, 58, 24, 0.5)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WORLD, WORLD);
}

function drawGrid(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.strokeStyle = "rgba(70, 48, 22, 0.16)";
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  for (let p = 100; p < WORLD; p += 100) {
    ctx.moveTo(p, 0);
    ctx.lineTo(p, WORLD);
    ctx.moveTo(0, p);
    ctx.lineTo(WORLD, p);
  }
  ctx.stroke();
  ctx.restore();
}

function drawControlZones(
  ctx: CanvasRenderingContext2D,
  input: BaseLayerInput,
) {
  const { locations, factions, knowledge } = input;
  ctx.save();
  ctx.globalCompositeOperation = "multiply";

  for (const loc of locations) {
    if (knowledge[loc.id] !== "confirmed") continue;
    const radius = ZONE_RADIUS[loc.category];
    const faction = loc.controllingFactionId
      ? factions[loc.controllingFactionId]
      : undefined;
    if (!radius || !faction) continue;

    const { x, y } = loc.mapCoords;
    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
    grad.addColorStop(0, hexToRgba(faction.color, 0.42));
    grad.addColorStop(0.65, hexToRgba(faction.color, 0.2));
    grad.addColorStop(1, hexToRgba(faction.color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    if (loc.status === "contested" || loc.status === "besieged") {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius * 0.72, 0, Math.PI * 2);
      ctx.clip();
      ctx.strokeStyle = hexToRgba(faction.color, 0.55);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      for (let d = -radius * 2; d < radius * 2; d += 7) {
        ctx.moveTo(x + d - radius, y + radius);
        ctx.lineTo(x + d + radius, y - radius);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawFog(ctx: CanvasRenderingContext2D, input: BaseLayerInput) {
  const { canvas } = ctx;
  const { locations, knowledge } = input;

  // Fog is built on its own canvas so holes can be punched out of it.
  const fog = document.createElement("canvas");
  fog.width = canvas.width;
  fog.height = canvas.height;
  const f = fog.getContext("2d")!;
  const s = canvas.width / WORLD;
  f.setTransform(s, 0, 0, s, 0, 0);

  f.fillStyle = "rgba(34, 24, 12, 0.88)";
  f.fillRect(0, 0, WORLD, WORLD);

  f.globalCompositeOperation = "destination-out";
  for (const loc of locations) {
    const k = knowledge[loc.id] ?? "unknown";
    if (k === "unknown" || loc.category === "region") continue;
    const r = REVEAL_RADIUS[k];
    const { x, y } = loc.mapCoords;
    const grad = f.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, "rgba(0, 0, 0, 1)");
    grad.addColorStop(0.55, "rgba(0, 0, 0, 0.85)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    f.fillStyle = grad;
    f.beginPath();
    f.arc(x, y, r, 0, Math.PI * 2);
    f.fill();
  }

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(fog, 0, 0);
  ctx.restore();
}

/** Redraws the whole base layer. Call it when data changes, not on pan/zoom. */
export function drawBaseLayer(
  canvas: HTMLCanvasElement,
  input: BaseLayerInput,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const s = canvas.width / WORLD;
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.clearRect(0, 0, WORLD, WORLD);

  drawParchment(ctx, input.parchment);
  drawGrid(ctx);
  drawControlZones(ctx, input);
  if (input.fog) drawFog(ctx, input);
}
