// packages/models/src/environment/textures/ground.texture.ts
import * as THREE from "three";

const GROUND_SEED = 0x6d2b79f5;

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

    ctx.fillStyle = speckleColor;
    const numSpeckles = width * height * density;
    for (let i = 0; i < numSpeckles; i++) {
      const x = random() * width;
      const y = random() * height;
      const size = random() * 1.5 + 0.5;
      ctx.globalAlpha = random() * 0.3 + 0.1;
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;
  }

  return canvas;
}

export function createProceduralGroundTextures(): {
  colorMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const colorCanvas = createNoiseCanvas(
    256,
    256,
    "#a48c5b",
    "#6e5b38",
    0.15,
    GROUND_SEED,
  );
  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.wrapS = THREE.RepeatWrapping;
  colorMap.wrapT = THREE.RepeatWrapping;

  const roughCanvas = createNoiseCanvas(
    256,
    256,
    "#cccccc",
    "#555555",
    0.08,
    GROUND_SEED ^ 0x9e3779b9,
  );
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { colorMap, roughnessMap };
}

const groundTextureCache = new Map<
  number,
  ReturnType<typeof createProceduralGroundTextures>
>();

export function getProceduralGroundTextures(
  repeatScale = 1,
): ReturnType<typeof createProceduralGroundTextures> {
  const cached = groundTextureCache.get(repeatScale);
  if (cached) return cached;

  const textures = createProceduralGroundTextures();
  textures.colorMap.repeat.set(repeatScale, repeatScale);
  textures.roughnessMap.repeat.set(repeatScale, repeatScale);
  groundTextureCache.set(repeatScale, textures);
  return textures;
}

export function disposeGroundTextures(): void {
  for (const textures of groundTextureCache.values()) {
    textures.colorMap.dispose();
    textures.roughnessMap.dispose();
  }
  groundTextureCache.clear();
}
