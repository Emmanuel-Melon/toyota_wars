// packages/models/src/environment/textures/ground.texture.ts
import * as THREE from "three";

const GROUND_SEED = 0x6d2b79f5;
const RIPPLE_SIZE = 256;
const MACRO_SIZE = 256;
const TWO_PI = Math.PI * 2;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function createNoiseCanvas(
  width: number,
  height: number,
  baseColor: string,
  speckleColor: string,
  highlightColor: string | null,
  density: number,
  seed: number,
): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const random = mulberry32(seed);

  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, width, height);

    const numSpeckles = width * height * density;
    for (let i = 0; i < numSpeckles; i++) {
      const x = random() * width;
      const y = random() * height;
      const size = random() * 1.5 + 0.5;
      ctx.fillStyle =
        highlightColor && random() > 0.62 ? highlightColor : speckleColor;
      ctx.globalAlpha = random() * 0.24 + 0.06;
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;
  }

  return canvas;
}

/**
 * Tileable tangent-space wind-blown sand-ripple normal map.
 * All harmonic terms are integer multiples of 2*PI so edges wrap seamlessly.
 */
function createSandRippleNormalMap(): THREE.DataTexture {
  const size = RIPPLE_SIZE;
  const heights = new Float32Array(size * size);
  const rand = mulberry32(GROUND_SEED ^ 0x51a7f311);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      // Primary asymmetric wind-blown sand ripples (wavy diagonal ridges)
      const warp =
        0.48 * Math.sin(TWO_PI * (2 * v - u)) +
        0.24 * Math.cos(TWO_PI * (3 * u + v));
      const phase = TWO_PI * (5 * u + 2 * v) + warp;
      // Asymmetric crest (steeper leeward face like real desert ripples)
      const primary = Math.sin(phase) + 0.28 * Math.sin(2 * phase - 0.6);
      const secondary =
        0.22 * Math.sin(TWO_PI * (11 * u + 4 * v) + 0.4 * Math.sin(TWO_PI * 3 * v));
      const grain = (rand() - 0.5) * 0.22;
      heights[y * size + x] = primary * 0.62 + secondary + grain;
    }
  }

  const data = new Uint8Array(size * size * 4);
  const strength = 1.65;
  for (let y = 0; y < size; y++) {
    const yPrev = (y - 1 + size) % size;
    const yNext = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xPrev = (x - 1 + size) % size;
      const xNext = (x + 1) % size;
      const dx = (heights[y * size + xNext] - heights[y * size + xPrev]) * strength;
      const dy = (heights[yNext * size + x] - heights[yPrev * size + x]) * strength;
      const invLen = 1 / Math.hypot(dx, dy, 1);
      const nx = -dx * invLen;
      const ny = -dy * invLen;
      const nz = invLen;
      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const normalMap = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.generateMipmaps = true;
  normalMap.minFilter = THREE.LinearMipmapLinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  normalMap.anisotropy = 4;
  normalMap.needsUpdate = true;
  return normalMap;
}

/**
 * Tileable low-frequency grayscale macro-noise texture (R8, ~64 KB) used for
 * breaking up terrain tiling at 40-80 m scale and perturbing soft road edges.
 */
function createMacroNoiseMap(): THREE.DataTexture {
  const size = MACRO_SIZE;
  const data = new Uint8Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const o1 =
        Math.sin(TWO_PI * (u + 0.23)) * Math.cos(TWO_PI * (v - 0.17)) * 0.5 +
        Math.sin(TWO_PI * (u - v + 0.41)) * 0.35;
      const o2 =
        Math.sin(TWO_PI * (2 * u + v + 0.11)) * 0.32 +
        Math.cos(TWO_PI * (u - 2 * v - 0.29)) * 0.28;
      const o3 =
        Math.sin(TWO_PI * (4 * u + 3 * v + 0.63)) * 0.18 +
        Math.cos(TWO_PI * (3 * u - 5 * v + 0.19)) * 0.14;
      const o4 =
        Math.sin(TWO_PI * (7 * u - 6 * v + 0.31)) * 0.08 +
        Math.cos(TWO_PI * (8 * u + 7 * v - 0.47)) * 0.07;

      const normalized = THREE.MathUtils.clamp(
        0.5 + (o1 * 0.42 + o2 * 0.34 + o3 * 0.24 + o4 * 0.18) * 0.55,
        0,
        1,
      );
      data[y * size + x] = Math.round(normalized * 255);
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RedFormat);
  texture.unpackAlignment = 1;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export type ProceduralGroundTextures = {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  normalMap: THREE.DataTexture;
  macroNoiseMap: THREE.DataTexture;
};

export function createProceduralGroundTextures(): ProceduralGroundTextures {
  const colorCanvas = createNoiseCanvas(
    256,
    256,
    "#b89364",
    "#85643e",
    "#cfb082",
    0.16,
    GROUND_SEED,
  );
  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;
  colorMap.anisotropy = 4;

  const roughCanvas = createNoiseCanvas(
    256,
    256,
    "#e4e4e4",
    "#b4b4b4",
    "#f4f4f4",
    0.08,
    GROUND_SEED ^ 0x9e3779b9,
  );
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  const normalMap = createSandRippleNormalMap();
  const macroNoiseMap = createMacroNoiseMap();

  return { colorMap, roughnessMap, normalMap, macroNoiseMap };
}

const groundTextureCache = new Map<number, ProceduralGroundTextures>();

export function getProceduralGroundTextures(
  repeatScale = 1,
): ProceduralGroundTextures {
  const cached = groundTextureCache.get(repeatScale);
  if (cached) return cached;

  const textures = createProceduralGroundTextures();
  textures.colorMap.repeat.set(repeatScale, repeatScale);
  textures.roughnessMap.repeat.set(repeatScale, repeatScale);
  textures.normalMap.repeat.set(repeatScale, repeatScale);
  groundTextureCache.set(repeatScale, textures);
  return textures;
}

export function disposeGroundTextures(): void {
  for (const textures of groundTextureCache.values()) {
    textures.colorMap.dispose();
    textures.roughnessMap.dispose();
    textures.normalMap.dispose();
    textures.macroNoiseMap.dispose();
  }
  groundTextureCache.clear();
}
