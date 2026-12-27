// packages/models/src/environment/geometry/tree/tree.core.ts
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GeometryCache, mulberry32 } from "../shared";
import { TREE_CONFIG } from "./tree.config";
import type {
  CanopyOptions,
  Cluster,
  Ellipsoid,
  TreeCacheKey,
  TreeGeometry,
  TubeOptions,
  Vec3,
} from "./tree.types";

const CARD_CORNERS = [
  [-1, -1, 0, 0],
  [1, -1, 1, 0],
  [1, 1, 1, 1],
  [-1, 1, 0, 1],
] as const;

class TreeGeometryBuilder {
  private readonly cache = new GeometryCache<TreeCacheKey, TreeGeometry>(
    TREE_CONFIG.cache.maxEntries,
  );

  private createTube({
    points,
    radiusAt,
    tubular = TREE_CONFIG.tube.tubular,
    radial = TREE_CONFIG.tube.radial,
    gnarl = TREE_CONFIG.tube.gnarl,
    phase = TREE_CONFIG.tube.phase,
    vPerUnit = TREE_CONFIG.tube.vPerUnit,
  }: TubeOptions): THREE.BufferGeometry {
    const curve = new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
    );
    const length = curve.getLength();
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const center = new THREE.Vector3();
    const tangent = new THREE.Vector3();
    const prevTangent = new THREE.Vector3();
    const normal = new THREE.Vector3();
    const binormal = new THREE.Vector3();
    const axis = new THREE.Vector3();

    for (let i = 0; i <= tubular; i += 1) {
      const t = i / tubular;
      curve.getPointAt(t, center);
      curve.getTangentAt(t, tangent);

      if (i === 0) {
        normal.set(
          Math.abs(tangent.x) > 0.9 ? 0 : 1,
          0,
          Math.abs(tangent.x) > 0.9 ? 1 : 0,
        );
        normal.addScaledVector(tangent, -normal.dot(tangent)).normalize();
      } else {
        axis.crossVectors(prevTangent, tangent);
        if (axis.lengthSq() > 1e-10) {
          const angle = Math.acos(
            THREE.MathUtils.clamp(prevTangent.dot(tangent), -1, 1),
          );
          normal.applyAxisAngle(axis.normalize(), angle);
        }
      }
      prevTangent.copy(tangent);
      binormal.crossVectors(tangent, normal).normalize();

      const r = radiusAt(t);
      for (let j = 0; j <= radial; j += 1) {
        const a = (j / radial) * Math.PI * 2;
        const wobble =
          1 +
          gnarl * Math.sin(a * 3 + t * 6 + phase) +
          gnarl * 0.6 * Math.sin(a * 5 - t * 13 + phase * 1.7);
        const c = Math.cos(a) * r * wobble;
        const s = Math.sin(a) * r * wobble;
        positions.push(
          center.x + normal.x * c + binormal.x * s,
          center.y + normal.y * c + binormal.y * s,
          center.z + normal.z * c + binormal.z * s,
        );
        uvs.push(j / radial, t * length * vPerUnit);
      }
    }

    for (let i = 0; i < tubular; i += 1) {
      for (let j = 0; j < radial; j += 1) {
        const a = i * (radial + 1) + j;
        const b = a + radial + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  private mergeTubes(tubes: THREE.BufferGeometry[]): THREE.BufferGeometry {
    const merged = mergeGeometries(tubes, false);
    tubes.forEach((t) => t.dispose());
    if (!merged) throw new Error("Failed to merge trunk geometry");
    return merged;
  }

  private createLeafCanopy(
    rand: () => number,
    clusters: readonly Cluster[],
    dome: Ellipsoid,
    { size, flatness }: CanopyOptions,
  ): THREE.BufferGeometry {
    const cfg = TREE_CONFIG.canopy;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const Y = new THREE.Vector3(0, 1, 0);
    const domeCenter = new THREE.Vector3(...dome.center);
    const domeRadii = new THREE.Vector3(...dome.radii);
    const p = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const n = new THREE.Vector3();
    const ref = new THREE.Vector3();
    const right = new THREE.Vector3();
    const up = new THREE.Vector3();
    const rx = new THREE.Vector3();
    const ry = new THREE.Vector3();
    const corner = new THREE.Vector3();
    const local = new THREE.Vector3();
    const vertexNormal = new THREE.Vector3();

    for (const cluster of clusters) {
      for (let i = 0; i < cluster.cards; i += 1) {
        dir.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
        if (dir.lengthSq() < 1e-4) dir.set(0, 1, 0);
        dir.normalize();
        const r = Math.pow(rand(), cfg.shellBias);
        p.set(
          cluster.center[0] + dir.x * cluster.radii[0] * r,
          cluster.center[1] + dir.y * cluster.radii[1] * r,
          cluster.center[2] + dir.z * cluster.radii[2] * r,
        );

        n.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1)
          .normalize()
          .multiplyScalar(1 - flatness)
          .addScaledVector(Y, flatness)
          .normalize();
        const nearVertical = Math.abs(n.y) > cfg.verticalNormalThreshold;
        ref.set(nearVertical ? 1 : 0, nearVertical ? 0 : 1, 0);
        right.crossVectors(ref, n).normalize();
        up.crossVectors(n, right);

        const spin = rand() * Math.PI * 2;
        const cs = Math.cos(spin);
        const sn = Math.sin(spin);
        rx.copy(right).multiplyScalar(cs).addScaledVector(up, sn);
        ry.copy(up).multiplyScalar(cs).addScaledVector(right, -sn);
        const half = (size[0] + rand() * (size[1] - size[0])) / 2;

        const base = positions.length / 3;
        for (const [sx, sy, u, v] of CARD_CORNERS) {
          corner
            .copy(p)
            .addScaledVector(rx, sx * half)
            .addScaledVector(ry, sy * half);
          positions.push(corner.x, corner.y, corner.z);

          local.copy(corner).sub(domeCenter).divide(domeRadii);
          const outer = Math.min(1, local.length());
          const top = THREE.MathUtils.clamp((local.y + 1) / 2, 0, 1);
          vertexNormal
            .copy(local)
            .normalize()
            .multiplyScalar(cfg.domeNormalWeight)
            .addScaledVector(n, cfg.cardNormalWeight)
            .normalize();
          normals.push(vertexNormal.x, vertexNormal.y, vertexNormal.z);

          const shade =
            cfg.shadeBase + cfg.shadeTopWeight * top + cfg.shadeOuterWeight * outer;
          colors.push(shade, shade, shade);
          uvs.push(u, v);
        }
        indices.push(
          base,
          base + 1,
          base + 2,
          base,
          base + 2,
          base + 3,
          base,
          base + 2,
          base + 1,
          base,
          base + 3,
          base + 2,
        );
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }

  private buildAcaciaGeometry(seed: number): TreeGeometry {
    const cfg = TREE_CONFIG.acacia;
    const rand = mulberry32(seed);
    const lean = (rand() - 0.5) * cfg.leanRange;
    const forkY = cfg.forkYBase + rand() * cfg.forkYSpan;
    const fork: Vec3 = [lean, forkY, (rand() - 0.5) * cfg.forkZSpan];

    const tubes = [
      this.createTube({
        points: [
          [0, -0.15, 0],
          [lean * 0.25, 1.2, 0.05],
          [lean * 0.65, 2.4, -0.1],
          fork,
        ],
        radiusAt: (t) => 0.14 + 0.13 * (1 - t) + 0.22 * Math.exp(-t * 10),
        tubular: cfg.trunkSegments,
        radial: cfg.trunkRadial,
        phase: rand() * 6,
      }),
    ];

    const clusters: Cluster[] = [];
    const limbCount = cfg.limbMinCount + (rand() > 0.5 ? 1 : 0);
    for (let k = 0; k < limbCount; k += 1) {
      const angle = (k / limbCount) * Math.PI * 2 + rand() * 0.7;
      const reach = cfg.limbReachBase + rand() * cfg.limbReachSpan;
      const rise = cfg.limbRiseBase + rand() * cfg.limbRiseSpan;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      const tip: Vec3 = [
        fork[0] + dx * reach,
        forkY + rise,
        fork[2] + dz * reach,
      ];
      const mid: Vec3 = [
        fork[0] + dx * reach * 0.4,
        forkY + rise * 0.75,
        fork[2] + dz * reach * 0.4,
      ];

      tubes.push(
        this.createTube({
          points: [[fork[0], forkY - 0.15, fork[2]], mid, tip],
          radiusAt: (t) => 0.12 - 0.07 * t,
          tubular: cfg.limbSegments,
          radial: cfg.limbRadial,
          gnarl: cfg.limbGnarl,
          phase: rand() * 6,
        }),
      );
      clusters.push({
        center: [tip[0], tip[1] + 0.35, tip[2]],
        radii: [1.9, 0.38, 1.9],
        cards: cfg.limbCards,
      });
    }
    clusters.push({
      center: [fork[0], forkY + 1.3, fork[2]],
      radii: [2.2, 0.4, 2.2],
      cards: cfg.crownCards,
    });

    return {
      trunk: this.mergeTubes(tubes),
      canopy: this.createLeafCanopy(
        rand,
        clusters,
        { center: [fork[0], forkY + 1.4, fork[2]], radii: [4.2, 1.1, 4.2] },
        { size: cfg.canopySize, flatness: cfg.flatness },
      ),
    };
  }

  private buildShadeTreeGeometry(seed: number): TreeGeometry {
    const cfg = TREE_CONFIG.shade;
    const rand = mulberry32(seed);
    const lean = (rand() - 0.5) * cfg.leanRange;
    const forkY = cfg.forkYBase + rand() * cfg.forkYSpan;
    const fork: Vec3 = [lean, forkY, 0];

    const tubes = [
      this.createTube({
        points: [[0, -0.15, 0], [lean * 0.3, 1.1, 0], fork],
        radiusAt: (t) => 0.2 + 0.12 * (1 - t) + 0.2 * Math.exp(-t * 9),
        tubular: cfg.trunkSegments,
        radial: cfg.trunkRadial,
        phase: rand() * 6,
      }),
    ];

    const clusters: Cluster[] = [];
    for (let k = 0; k < cfg.limbCount; k += 1) {
      const angle = (k / cfg.limbCount) * Math.PI * 2 + rand() * 0.8;
      const reach = cfg.limbReachBase + rand() * cfg.limbReachSpan;
      const rise = cfg.limbRiseBase + rand() * cfg.limbRiseSpan;
      const dx = Math.cos(angle);
      const dz = Math.sin(angle);
      const tip: Vec3 = [fork[0] + dx * reach, forkY + rise, dz * reach];
      tubes.push(
        this.createTube({
          points: [
            [fork[0], forkY - 0.1, 0],
            [fork[0] + dx * reach * 0.4, forkY + rise * 0.7, dz * reach * 0.4],
            tip,
          ],
          radiusAt: (t) => 0.11 - 0.06 * t,
          tubular: cfg.limbSegments,
          radial: cfg.limbRadial,
          phase: rand() * 6,
        }),
      );
      clusters.push({
        center: [tip[0], tip[1] + 0.6, tip[2]],
        radii: [1.6, 1.3, 1.6],
        cards: cfg.limbCards,
      });
    }
    clusters.push({
      center: [lean, forkY + 2.2, 0],
      radii: [1.8, 1.3, 1.8],
      cards: cfg.crownCards,
    });

    return {
      trunk: this.mergeTubes(tubes),
      canopy: this.createLeafCanopy(
        rand,
        clusters,
        { center: [lean, forkY + 1.9, 0], radii: [3.1, 2.4, 3.1] },
        { size: cfg.canopySize, flatness: cfg.flatness },
      ),
    };
  }

  createAcaciaGeometry(seed: number): TreeGeometry {
    return this.cache.getOrCreate(`acacia:${seed}`, () =>
      this.buildAcaciaGeometry(seed),
    );
  }

  createShadeTreeGeometry(seed: number): TreeGeometry {
    return this.cache.getOrCreate(`shade:${seed}`, () =>
      this.buildShadeTreeGeometry(seed),
    );
  }

  disposeCache(): void {
    this.cache.dispose();
  }
}

const builder = new TreeGeometryBuilder();

export function createAcaciaGeometry(seed: number): TreeGeometry {
  return builder.createAcaciaGeometry(seed);
}

export function createShadeTreeGeometry(seed: number): TreeGeometry {
  return builder.createShadeTreeGeometry(seed);
}

export function disposeTreeGeometryCache(): void {
  builder.disposeCache();
}
