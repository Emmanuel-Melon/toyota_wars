// packages/models/src/environment/geometry/road/road-chunk.core.ts
import * as THREE from "three";
import type { RoadChunkRefVisual, TerrainSampler } from "../../types";
import { ROAD_CHUNK_CONFIG } from "./road-chunk.config";
import type { RoadSampleRow } from "./road-chunk.types";

class RoadChunkGeometryBuilder {
  private getSegmentSubdivisions(
    path: RoadChunkRefVisual["path"],
    i: number,
    next: number,
  ): number {
    const cfg = ROAD_CHUNK_CONFIG;
    if (i === next) return 1;
    const ax = path.dx[i];
    const az = path.dz[i];
    const bx = path.dx[next];
    const bz = path.dz[next];
    const lenA = Math.hypot(ax, az);
    const lenB = Math.hypot(bx, bz);
    if (lenA < 1e-6 || lenB < 1e-6) {
      return cfg.baseLongitudinalSubdivisions;
    }

    const dot = Math.max(-1, Math.min(1, (ax * bx + az * bz) / (lenA * lenB)));
    const angle = Math.acos(dot);
    const turnSteps = Math.ceil(
      (angle / (Math.PI * 0.5)) * cfg.maxTurnSubdivisions,
    );

    const segDist = Math.hypot(
      path.x[next] - path.x[i],
      path.z[next] - path.z[i],
    );
    const lengthSteps = Math.ceil(segDist / cfg.lengthSubdivisionStep);

    return Math.max(
      cfg.baseLongitudinalSubdivisions,
      Math.min(cfg.maxTurnSubdivisions, Math.max(turnSteps, lengthSteps)),
    );
  }

  build(
    { path, from, to }: RoadChunkRefVisual,
    terrain: TerrainSampler,
  ): THREE.BufferGeometry {
    const cfg = ROAD_CHUNK_CONFIG;
    const lateralSegments = Math.max(
      cfg.minLateralSegments,
      Math.ceil(path.width / cfg.targetLateralStep),
    );
    const columns = lateralSegments + 1;
    const half = path.width / 2;

    const sampleRow = (i: number, next: number, t: number): RoadSampleRow => {
      const x0 = path.x[i];
      const z0 = path.z[i];

      if (i === next) {
        const len = Math.hypot(path.dx[i], path.dz[i]) || 1;
        return {
          x: x0,
          z: z0,
          dirX: path.dx[i] / len,
          dirZ: path.dz[i] / len,
          distance: path.dist[i],
        };
      }

      const x1 = path.x[next];
      const z1 = path.z[next];
      const chordLen = Math.hypot(x1 - x0, z1 - z0);
      const tangentScale = Math.min(
        chordLen * cfg.tangentScale.maxChordRatio,
        Math.max(
          chordLen * cfg.tangentScale.minChordRatio,
          path.width * cfg.tangentScale.widthFactor,
        ),
      );

      const len0 = Math.hypot(path.dx[i], path.dz[i]) || 1;
      const len1 = Math.hypot(path.dx[next], path.dz[next]) || 1;
      const m0x = (path.dx[i] / len0) * tangentScale;
      const m0z = (path.dz[i] / len0) * tangentScale;
      const m1x = (path.dx[next] / len1) * tangentScale;
      const m1z = (path.dz[next] / len1) * tangentScale;

      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;

      const centerX = h00 * x0 + h10 * m0x + h01 * x1 + h11 * m1x;
      const centerZ = h00 * z0 + h10 * m0z + h01 * z1 + h11 * m1z;

      const dh00 = 6 * t2 - 6 * t;
      const dh10 = 3 * t2 - 4 * t + 1;
      const dh01 = -6 * t2 + 6 * t;
      const dh11 = 3 * t2 - 2 * t;

      let tx = dh00 * x0 + dh10 * m0x + dh01 * x1 + dh11 * m1x;
      let tz = dh00 * z0 + dh10 * m0z + dh01 * z1 + dh11 * m1z;
      let tLen = Math.hypot(tx, tz);
      if (tLen < 1e-6) {
        tx = m1x || m0x;
        tz = m1z || m0z;
        tLen = Math.hypot(tx, tz) || 1;
      }

      return {
        x: centerX,
        z: centerZ,
        dirX: tx / tLen,
        dirZ: tz / tLen,
        distance: path.dist[i] + (path.dist[next] - path.dist[i]) * t,
      };
    };

    const rows: RoadSampleRow[] = [];
    for (let segment = 0; segment < to - from; segment++) {
      const i = from + segment;
      const next = i + 1;
      const steps = this.getSegmentSubdivisions(path, i, next);
      for (let step = 0; step < steps; step++) {
        rows.push(sampleRow(i, next, step / steps));
      }
    }
    rows.push(sampleRow(to, to, 0));

    const arc = new Float64Array(rows.length);
    for (let r = 1; r < rows.length; r++) {
      arc[r] =
        arc[r - 1] +
        Math.hypot(rows[r].x - rows[r - 1].x, rows[r].z - rows[r - 1].z);
    }
    const arcTotal = arc[arc.length - 1] || 1;
    const distanceStart = path.dist[from];
    const distanceSpan = path.dist[to] - distanceStart;
    for (let r = 0; r < rows.length; r++) {
      rows[r].distance =
        distanceSpan > 0
          ? distanceStart + (arc[r] / arcTotal) * distanceSpan
          : arc[r];
    }

    const turnRadius = new Float64Array(rows.length);
    turnRadius.fill(Infinity);
    for (let r = 0; r < rows.length; r++) {
      const prev = rows[Math.max(0, r - 1)];
      const next = rows[Math.min(rows.length - 1, r + 1)];
      const cross = prev.dirX * next.dirZ - prev.dirZ * next.dirX;
      const dot = prev.dirX * next.dirX + prev.dirZ * next.dirZ;
      const angle = Math.abs(Math.atan2(cross, dot));
      const span =
        arc[Math.min(rows.length - 1, r + 1)] - arc[Math.max(0, r - 1)];
      if (angle > cfg.turnRadius.minAngle && span > cfg.turnRadius.minSpan) {
        turnRadius[r] = Math.max(
          half * cfg.turnRadius.minHalfWidthFactor,
          (span / angle) * cfg.turnRadius.curvatureScale,
        );
      }
    }

    const pos = new Float32Array(rows.length * columns * 3);
    const uv = new Float32Array(rows.length * columns * 2);
    const vertexCount = rows.length * columns;
    const idx =
      vertexCount > cfg.indexBuffer.uint16Limit
        ? new Uint32Array((rows.length - 1) * lateralSegments * 6)
        : new Uint16Array((rows.length - 1) * lateralSegments * 6);
    let indexCursor = 0;

    for (let r = 0; r < rows.length; r++) {
      const row = rows[r];
      const nx = -row.dirZ;
      const nz = row.dirX;
      const radius = turnRadius[r];
      const effectiveHalf = Number.isFinite(radius) ? Math.min(half, radius) : half;
      for (let j = 0; j < columns; j++) {
        const lateral = -1 + (2 * j) / lateralSegments;
        const offset = lateral * effectiveHalf;
        const x = row.x + nx * offset;
        const z = row.z + nz * offset;
        const k = r * columns + j;
        pos[k * 3] = x;
        pos[k * 3 + 1] = terrain.getHeight(x, z) + cfg.surfaceLift;
        pos[k * 3 + 2] = z;
        uv[k * 2] = (lateral + 1) / 2;
        uv[k * 2 + 1] = row.distance / path.width;
      }
    }

    for (let r = 0; r < rows.length - 1; r++) {
      for (let j = 0; j < lateralSegments; j++) {
        const a = r * columns + j;
        const b = a + 1;
        const c = a + columns;
        const d = c + 1;
        idx[indexCursor++] = a;
        idx[indexCursor++] = b;
        idx[indexCursor++] = c;
        idx[indexCursor++] = b;
        idx[indexCursor++] = d;
        idx[indexCursor++] = c;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.setIndex(new THREE.BufferAttribute(idx, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

const builder = new RoadChunkGeometryBuilder();

export function buildRoadChunkGeometry(
  ref: RoadChunkRefVisual,
  terrain: TerrainSampler,
): THREE.BufferGeometry {
  return builder.build(ref, terrain);
}
