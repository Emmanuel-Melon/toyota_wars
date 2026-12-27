// packages/models/src/environment/geometry/shared.ts
import * as THREE from "three";
import { ImprovedNoise } from "three/examples/jsm/math/ImprovedNoise.js";

const perlin = new ImprovedNoise();

/** Deterministic 32-bit PRNG returning values in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fractal Brownian motion using Three's ImprovedNoise. */
export function fbm(
  x: number,
  y: number,
  z: number,
  octaves: number,
  lacunarity = 2.03,
  gain = 0.5,
): number {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += amp * perlin.noise(x * freq, y * freq, z * freq);
    freq *= lacunarity;
    amp *= gain;
  }
  return sum;
}

export type DisposableGeometry =
  | THREE.BufferGeometry
  | Record<string, THREE.BufferGeometry>;

function disposeValue(value: DisposableGeometry): void {
  if (value instanceof THREE.BufferGeometry) {
    value.dispose();
    return;
  }
  for (const geo of Object.values(value)) {
    geo.dispose();
  }
}

/**
 * Bounded LRU cache for shared Three.js geometries.
 * Callers must NOT call `.dispose()` on cached entries individually;
 * use `delete()` / `clear()` / `dispose()` on the cache instead.
 */
export class GeometryCache<
  K,
  V extends DisposableGeometry = THREE.BufferGeometry,
> {
  private readonly entries = new Map<K, V>();
  private readonly maxEntries: number;

  constructor(maxEntries = Infinity) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  get size(): number {
    return this.entries.size;
  }

  has(key: K): boolean {
    return this.entries.has(key);
  }

  getOrCreate(key: K, factory: () => V): V {
    const existing = this.entries.get(key);
    if (existing !== undefined) {
      // Refresh LRU position.
      this.entries.delete(key);
      this.entries.set(key, existing);
      return existing;
    }

    const created = factory();
    this.entries.set(key, created);
    this.evictIfNeeded();
    return created;
  }

  delete(key: K): boolean {
    const existing = this.entries.get(key);
    if (existing === undefined) return false;
    this.entries.delete(key);
    disposeValue(existing);
    return true;
  }

  /** Dispose all cached geometries and empty the cache. */
  dispose(): void {
    for (const value of this.entries.values()) {
      disposeValue(value);
    }
    this.entries.clear();
  }

  private evictIfNeeded(): void {
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) break;
      const oldestValue = this.entries.get(oldestKey);
      this.entries.delete(oldestKey);
      if (oldestValue !== undefined) disposeValue(oldestValue);
    }
  }
}