// apps/toyota-wars/feature/effects/explosion-recipe.ts
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import {
  ApplyForce,
  Bezier,
  ColorOverLife,
  ConeEmitter,
  ConstantColor,
  ConstantValue,
  Gradient,
  IntervalValue,
  ParticleSystem,
  PiecewiseBezier,
  RotationOverLife,
  SizeOverLife,
  SphereEmitter,
  Vector3 as QuarkVector3,
  Vector4,
} from "three.quarks";

export type ExplosionMaterials = {
  flash: THREE.MeshBasicMaterial;
  fireball: THREE.MeshBasicMaterial;
  smoke: THREE.MeshBasicMaterial;
  dirt: THREE.MeshBasicMaterial;
  sparks: THREE.MeshBasicMaterial;
};

export type ExplosionLayers = {
  flash?: ParticleSystem;
  fireball: ParticleSystem;
  smoke: ParticleSystem;
  dirt?: ParticleSystem;
  sparks: ParticleSystem;
};

let softTexture: THREE.CanvasTexture | null = null;
let cloudTexture: THREE.CanvasTexture | null = null;

export function getSoftTexture() {
  if (softTexture) return softTexture;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const gradient = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2,
  );
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(0.35, "rgba(255,255,255,0.65)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  softTexture = new THREE.CanvasTexture(canvas);
  softTexture.colorSpace = THREE.SRGBColorSpace;
  return softTexture;
}

/**
 * Procedural multi-lobe billowy cloud sprite so explosion fireballs, smoke
 * columns, and sand plumes read as rolling turbulent clouds rather than smooth dots.
 */
export function getCloudTexture() {
  if (cloudTexture) return cloudTexture;
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  // Deterministic overlapping puffs with soft radial falloff
  const lobes: ReadonlyArray<[x: number, y: number, r: number, a: number]> = [
    [64, 64, 44, 0.78],
    [46, 56, 32, 0.62],
    [82, 58, 30, 0.62],
    [58, 42, 28, 0.56],
    [74, 80, 30, 0.55],
    [44, 76, 26, 0.52],
    [84, 44, 22, 0.44],
    [52, 86, 22, 0.4],
    [68, 52, 24, 0.5],
  ];

  for (let i = 0; i < lobes.length; i += 1) {
    const [cx, cy, radius, alpha] = lobes[i];
    const g = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
    g.addColorStop(0, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.55, `rgba(235,235,235,${alpha * 0.55})`);
    g.addColorStop(1, "rgba(200,200,200,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft outer mask so edges never clip against the quad boundary
  ctx.globalCompositeOperation = "destination-in";
  const mask = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
  mask.addColorStop(0, "rgba(255,255,255,1)");
  mask.addColorStop(0.7, "rgba(255,255,255,0.85)");
  mask.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = "source-over";

  cloudTexture = new THREE.CanvasTexture(canvas);
  cloudTexture.colorSpace = THREE.SRGBColorSpace;
  return cloudTexture;
}

function createSoftMaterial(blending: THREE.Blending) {
  return new THREE.MeshBasicMaterial({
    map: getSoftTexture(),
    color: 0xffffff,
    transparent: true,
    depthWrite: false,
    blending,
  });
}

function createCloudMaterial(blending: THREE.Blending) {
  return new THREE.MeshBasicMaterial({
    map: getCloudTexture(),
    color: 0xffffff,
    transparent: true,
    depthWrite: false,
    blending,
  });
}

export function useExplosionMaterials(): ExplosionMaterials {
  const materials = useMemo<ExplosionMaterials>(
    () => ({
      flash: createSoftMaterial(THREE.AdditiveBlending),
      fireball: createCloudMaterial(THREE.AdditiveBlending),
      smoke: createCloudMaterial(THREE.NormalBlending),
      dirt: createCloudMaterial(THREE.NormalBlending),
      sparks: createSoftMaterial(THREE.AdditiveBlending),
    }),
    [],
  );

  useEffect(
    () => () => {
      materials.flash.dispose();
      materials.fireball.dispose();
      materials.smoke.dispose();
      materials.dirt.dispose();
      materials.sparks.dispose();
    },
    [materials],
  );

  return materials;
}

function white() {
  return new ConstantColor(new Vector4(1, 1, 1, 1));
}

/** Brief, blinding incandescent core flash at detonation (t = 0..0.22s). */
export function createExplosionFlash(material: THREE.MeshBasicMaterial) {
  return new ParticleSystem({
    duration: 0.25,
    looping: false,
    worldSpace: true,
    renderOrder: 3,
    emissionOverTime: new ConstantValue(0),
    emissionBursts: [
      {
        time: 0,
        count: new ConstantValue(5),
        cycle: 1,
        interval: 0,
        probability: 1,
      },
    ],
    shape: new SphereEmitter({ radius: 0.35, thickness: 1 }),
    startLife: new IntervalValue(0.1, 0.22),
    startSpeed: new IntervalValue(0.2, 1.4),
    startSize: new IntervalValue(4.2, 6.8),
    startColor: white(),
    material,
    behaviors: [
      new SizeOverLife(
        new PiecewiseBezier([[new Bezier(0.45, 1.25, 0.9, 0.1), 0]]),
      ),
      new ColorOverLife(
        new Gradient(
          [
            [new QuarkVector3(1, 0.98, 0.88), 0],
            [new QuarkVector3(1, 0.72, 0.28), 0.5],
            [new QuarkVector3(0.9, 0.25, 0.04), 1],
          ],
          [
            [1, 0],
            [0.85, 0.35],
            [0, 1],
          ],
        ),
      ),
    ],
  });
}

/** Turbulent, buoyant blackbody fireball expanding out of the blast center. */
export function createFireball(material: THREE.MeshBasicMaterial) {
  return new ParticleSystem({
    duration: 1.15,
    looping: false,
    worldSpace: true,
    renderOrder: 1,
    emissionOverTime: new ConstantValue(0),
    emissionBursts: [
      {
        time: 0,
        count: new ConstantValue(34),
        cycle: 1,
        interval: 0,
        probability: 1,
      },
    ],
    shape: new SphereEmitter({ radius: 0.9, thickness: 1 }),
    startLife: new IntervalValue(0.45, 1.05),
    startSpeed: new IntervalValue(2.0, 6.8),
    startSize: new IntervalValue(2.6, 5.2),
    startRotation: new IntervalValue(0, Math.PI * 2),
    startColor: white(),
    material,
    behaviors: [
      new SizeOverLife(
        new PiecewiseBezier([[new Bezier(0.35, 1.15, 1.0, 0.3), 0]]),
      ),
      new RotationOverLife(new IntervalValue(-1.1, 1.1)),
      new ApplyForce(new QuarkVector3(0, 1, 0), new ConstantValue(3.4)),
      new ColorOverLife(
        new Gradient(
          [
            [new QuarkVector3(1, 0.96, 0.75), 0],
            [new QuarkVector3(1, 0.55, 0.12), 0.32],
            [new QuarkVector3(0.75, 0.16, 0.02), 0.68],
            [new QuarkVector3(0.18, 0.03, 0.01), 1],
          ],
          [
            [0.95, 0],
            [0.82, 0.45],
            [0, 1],
          ],
        ),
      ),
    ],
  });
}

/** Towering dark ordnance smoke plume that billows and drifts upward. */
export function createExplosionSmoke(material: THREE.MeshBasicMaterial) {
  return new ParticleSystem({
    duration: 4.5,
    looping: false,
    worldSpace: true,
    renderOrder: 0,
    emissionOverTime: new ConstantValue(8),
    emissionBursts: [
      {
        time: 0.04,
        count: new ConstantValue(28),
        cycle: 1,
        interval: 0,
        probability: 1,
      },
      {
        time: 0.22,
        count: new ConstantValue(14),
        cycle: 1,
        interval: 0,
        probability: 1,
      },
    ],
    shape: new SphereEmitter({ radius: 1.25, thickness: 1 }),
    startLife: new IntervalValue(2.6, 5.2),
    startSpeed: new IntervalValue(1.4, 4.4),
    startSize: new IntervalValue(2.4, 4.6),
    startRotation: new IntervalValue(0, Math.PI * 2),
    startColor: white(),
    material,
    behaviors: [
      new SizeOverLife(
        new PiecewiseBezier([[new Bezier(0.55, 1.15, 1.75, 2.35), 0]]),
      ),
      new RotationOverLife(new IntervalValue(-0.55, 0.55)),
      new ApplyForce(new QuarkVector3(0, 1, 0), new ConstantValue(2.1)),
      new ColorOverLife(
        new Gradient(
          [
            [new QuarkVector3(0.32, 0.24, 0.18), 0],
            [new QuarkVector3(0.16, 0.15, 0.14), 0.35],
            [new QuarkVector3(0.24, 0.22, 0.2), 1],
          ],
          [
            [0, 0],
            [0.68, 0.14],
            [0.45, 0.6],
            [0, 1],
          ],
        ),
      ),
    ],
  });
}

/**
 * Conical desert sand & dirt ejecta plume blasted skyward from the impact crater
 * (oriented upward via `placeSystem(dirt, groundPos, WORLD_UP)`).
 */
export function createDirtEjecta(material: THREE.MeshBasicMaterial) {
  return new ParticleSystem({
    duration: 2.2,
    looping: false,
    worldSpace: true,
    renderOrder: 0,
    emissionOverTime: new ConstantValue(0),
    emissionBursts: [
      {
        time: 0.02,
        count: new ConstantValue(24),
        cycle: 1,
        interval: 0,
        probability: 1,
      },
    ],
    shape: new ConeEmitter({ radius: 0.85, angle: 0.58, thickness: 1 }),
    startLife: new IntervalValue(1.1, 2.1),
    startSpeed: new IntervalValue(8.5, 19.0),
    startSize: new IntervalValue(1.2, 2.8),
    startRotation: new IntervalValue(0, Math.PI * 2),
    startColor: white(),
    material,
    behaviors: [
      new ApplyForce(new QuarkVector3(0, -1, 0), new ConstantValue(17)),
      new SizeOverLife(
        new PiecewiseBezier([[new Bezier(0.65, 1.25, 1.7, 2.0), 0]]),
      ),
      new RotationOverLife(new IntervalValue(-0.9, 0.9)),
      new ColorOverLife(
        new Gradient(
          [
            [new QuarkVector3(0.46, 0.37, 0.25), 0],
            [new QuarkVector3(0.62, 0.52, 0.37), 0.55],
            [new QuarkVector3(0.7, 0.6, 0.45), 1],
          ],
          [
            [0.72, 0],
            [0.52, 0.45],
            [0, 1],
          ],
        ),
      ),
    ],
  });
}

/** High-velocity hot shrapnel & embers arcing outward under gravity. */
export function createSparks(material: THREE.MeshBasicMaterial) {
  return new ParticleSystem({
    duration: 1.6,
    looping: false,
    worldSpace: true,
    renderOrder: 2,
    emissionOverTime: new ConstantValue(0),
    emissionBursts: [
      {
        time: 0,
        count: new ConstantValue(75),
        cycle: 1,
        interval: 0,
        probability: 1,
      },
    ],
    shape: new SphereEmitter({ radius: 0.45, thickness: 1 }),
    startLife: new IntervalValue(0.45, 1.35),
    startSpeed: new IntervalValue(10, 24),
    startSize: new IntervalValue(0.11, 0.28),
    startColor: white(),
    material,
    behaviors: [
      new ApplyForce(new QuarkVector3(0, -1, 0), new ConstantValue(22)),
      new SizeOverLife(new PiecewiseBezier([[new Bezier(1, 0.8, 0.45, 0), 0]])),
      new ColorOverLife(
        new Gradient(
          [
            [new QuarkVector3(1, 0.95, 0.65), 0],
            [new QuarkVector3(1, 0.45, 0.06), 0.6],
            [new QuarkVector3(0.6, 0.1, 0.01), 1],
          ],
          [
            [1, 0],
            [0.85, 0.55],
            [0, 1],
          ],
        ),
      ),
    ],
  });
}

export function createExplosionLayers(
  materials: ExplosionMaterials,
): ExplosionLayers {
  return {
    flash: createExplosionFlash(materials.flash),
    fireball: createFireball(materials.fireball),
    smoke: createExplosionSmoke(materials.smoke),
    dirt: createDirtEjecta(materials.dirt),
    sparks: createSparks(materials.sparks),
  };
}

export function setExplosionScale(layers: ExplosionLayers, scale: number) {
  const value = Math.max(0.05, scale);
  layers.flash?.emitter.scale.setScalar(value);
  layers.fireball.emitter.scale.setScalar(value);
  layers.smoke.emitter.scale.setScalar(value);
  layers.dirt?.emitter.scale.setScalar(value);
  layers.sparks.emitter.scale.setScalar(value);
}
