import { describe, expect, it } from "vitest";
import {
  SpawnResolver,
  type SpawnResolverQuery,
} from "../spawn-resolver";

function makeRng(seed = 1337): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function baseQuery(
  overrides: Partial<SpawnResolverQuery> = {},
): SpawnResolverQuery {
  return {
    playerPos: { x: 0, y: 0, z: 0 },
    playerVel: { x: 0, z: 0 },
    cameraPos: { x: 0, y: 6, z: -10 },
    cameraForward: { x: 0, y: 0, z: 1 }, // looking +Z
    halfFovRad: (35 * Math.PI) / 180,
    bound: 900,
    getHeight: () => 0,
    colliders: [],
    rng: makeRng(),
    ...overrides,
  };
}

describe("SpawnResolver", () => {
  it("rejects unobstructed in-front points and picks out-of-FOV behind/side spawns on flat terrain", () => {
    const resolver = new SpawnResolver();
    const spawn = resolver.resolve(
      baseQuery({
        curatedNodes: [
          { x: 0, z: 180 }, // directly in front, unobstructed -> rejected
          { x: 0, z: -180 }, // directly behind camera -> valid
        ],
      }),
      { recordDebug: true },
    );

    expect(spawn).not.toBeNull();
    const snap = resolver.getLastSnapshot()!;
    const frontNode = snap.candidates.find((c) => c.x === 0 && c.z === 180);
    expect(frontNode?.status).toBe("rejected-los");
    expect(spawn!.z).toBeLessThan(120);
    expect(spawn!.initialSpeed).toBeGreaterThan(0);
  });

  it("accepts in-front points occluded by a terrain ridge with an ambush bonus", () => {
    const resolver = new SpawnResolver({ radialSamples: 8 });
    // Ridge wall at z = 100 rises to y = 25, hiding spawn at z = 180 from camera at y = 6
    const getHeight = (_x: number, z: number) =>
      Math.abs(z - 100) < 25 ? 25 : 0;

    const spawn = resolver.resolve(
      baseQuery({
        playerVel: { x: 0, z: 15 },
        getHeight,
        curatedNodes: [
          { x: 0, z: 180 }, // occluded in-front ridge ambush
          { x: 0, z: -180 }, // behind player
        ],
      }),
      { recordDebug: true },
    );

    expect(spawn).not.toBeNull();
    expect(spawn!.isAmbush).toBe(true);
    expect(spawn!.x).toBe(0);
    expect(spawn!.z).toBe(180);
  });

  it("rejects steep slopes (> 25 deg) and collider overlaps", () => {
    const resolver = new SpawnResolver();
    const getHeight = (x: number, _z: number) =>
      Math.abs(x + 160) < 25 ? 0 : x * 1.2;

    expect(
      resolver.validatePoint({ x: -160, z: 0 }, baseQuery({ getHeight })),
    ).toBe(true);

    expect(
      resolver.validatePoint(
        { x: -160, z: 0 },
        baseQuery({
          getHeight,
          colliders: [{ x: -158, z: 0, radius: 5 }],
        }),
      ),
    ).toBe(false);

    expect(
      resolver.validatePoint({ x: 160, z: 0 }, baseQuery({ getHeight })),
    ).toBe(false);
  });

  it("invalidates a convoy anchor when the player turns to look directly at it", () => {
    const resolver = new SpawnResolver();
    const anchor = { x: 0, z: -170 };

    expect(
      resolver.validatePoint(
        anchor,
        baseQuery({ cameraForward: { x: 0, y: 0, z: 1 } }),
      ),
    ).toBe(true);

    expect(
      resolver.validatePoint(
        anchor,
        baseQuery({ cameraForward: { x: 0, y: 0, z: -1 } }),
      ),
    ).toBe(false);
  });

  it("applies 0.5s backoff on failure and expands into fallback mode after 3 consecutive failures", () => {
    const resolver = new SpawnResolver({
      minDist: 120,
      maxDist: 200,
      fallbackFailureThreshold: 3,
      retryBackoffSec: 0.5,
      fallbackMaxDistScale: 1.5,
    });

    const blockedQuery = baseQuery({
      colliders: [{ x: 0, z: 0, radius: 210 }],
    });

    expect(resolver.resolve(blockedQuery)).toBeNull();
    expect(resolver.isReady()).toBe(false);
    expect(resolver.getConsecutiveFailures()).toBe(1);

    resolver.tick(0.5);
    expect(resolver.isReady()).toBe(true);
    expect(resolver.resolve(blockedQuery)).toBeNull();
    expect(resolver.getConsecutiveFailures()).toBe(2);

    resolver.tick(0.5);
    const fallbackSpawn = resolver.resolve(blockedQuery);
    expect(fallbackSpawn).not.toBeNull();
    expect(fallbackSpawn!.usedFallback).toBe(true);
    expect(resolver.getConsecutiveFailures()).toBe(0);
  });
});
