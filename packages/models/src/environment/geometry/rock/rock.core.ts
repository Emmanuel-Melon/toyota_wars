// packages/models/src/environment/geometry/rock/rock.core.ts
import * as THREE from "three";
import { ImprovedNoise } from "three/examples/jsm/math/ImprovedNoise.js";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fbm, GeometryCache, mulberry32 } from "../shared";
import { ROCK_CONFIG } from "./rock.config";

class RockGeometryBuilder {
  private readonly perlin = new ImprovedNoise();
  private readonly dark = new THREE.Color(ROCK_CONFIG.colors.dark);
  private readonly base = new THREE.Color(ROCK_CONFIG.colors.base);
  private readonly sand = new THREE.Color(ROCK_CONFIG.colors.sand);
  private readonly cache = new GeometryCache<number, THREE.BufferGeometry>(
    ROCK_CONFIG.variants,
  );

  private buildRockGeometry(variant: number): THREE.BufferGeometry {
    const { seed, scale, planes: planeCfg, noise, colors, baseY } = ROCK_CONFIG;
    const rand = mulberry32(variant * seed.multiplier + seed.offset);
    const off = rand() * seed.noiseOffsetScale;

    let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(
      1,
      ROCK_CONFIG.icoDetail,
    );
    geo.deleteAttribute("normal");
    geo.deleteAttribute("uv");
    geo = mergeVertices(geo);

    const sx = scale.xMin + rand() * scale.xSpan;
    const sy = scale.yMin + rand() * scale.ySpan;
    const sz = scale.zMin + rand() * scale.zSpan;

    const planes = Array.from(
      { length: planeCfg.minCount + Math.floor(rand() * planeCfg.extraCount) },
      () => ({
        n: new THREE.Vector3(
          rand() * 2 - 1,
          rand() * 1.2 - 0.5,
          rand() * 2 - 1,
        ).normalize(),
        d: planeCfg.minDistance + rand() * planeCfg.distanceSpan,
      }),
    );

    const pos = geo.attributes.position;
    const detail = new Float32Array(pos.count);
    const v = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);

      v.multiplyScalar(
        1 +
          fbm(
            v.x * noise.macroFreq + off,
            v.y * noise.macroFreq + off,
            v.z * noise.macroFreq + off,
            noise.macroOctaves,
          ) *
            noise.macroAmp,
      );
      v.set(v.x * sx, v.y * sy, v.z * sz);

      for (const { n, d } of planes) {
        const excess = v.dot(n) - d;
        if (excess > 0) v.addScaledVector(n, -excess * planeCfg.pushback);
      }

      const dn = fbm(
        v.x * noise.detailFreq + off,
        v.y * noise.detailFreq + off,
        v.z * noise.detailFreq + off,
        noise.detailOctaves,
      );
      const ridge =
        1 - Math.abs(this.perlin.noise(v.x * noise.ridgeFreq + off, v.y * noise.ridgeFreq, v.z * noise.ridgeFreq));
      v.multiplyScalar(1 + dn * noise.detailAmp + (ridge - 0.5) * noise.ridgeAmp);
      detail[i] = dn;

      const ledge = 1 + noise.ledgeAmp * Math.sin(v.y * noise.ledgeFreq + dn * noise.ledgeWarp);
      v.x *= ledge;
      v.z *= ledge;

      if (v.y < baseY) v.y = baseY + (v.y - baseY) * noise.floorClampBlend;

      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();

    const nrm = geo.attributes.normal;
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const band = 0.5 + 0.5 * Math.sin(y * colors.bandFreq + detail[i] * colors.bandWarp);
      c.copy(this.dark).lerp(this.base, colors.bandBase + band * colors.bandSpan);
      c.lerp(this.sand, Math.max(0, nrm.getY(i) - colors.sandThreshold) * colors.sandBlend);
      c.multiplyScalar(colors.detailBase + detail[i] * colors.detailScale);
      c.multiplyScalar(
        colors.aoBase +
          colors.aoSpan * THREE.MathUtils.smoothstep(y, baseY, baseY + colors.aoHeight),
      );
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  }

  getGeometry(variant: number): THREE.BufferGeometry {
    return this.cache.getOrCreate(variant, () => this.buildRockGeometry(variant));
  }

  disposeCache(): void {
    this.cache.dispose();
  }
}

const builder = new RockGeometryBuilder();

export function getRockGeometry(variant: number): THREE.BufferGeometry {
  return builder.getGeometry(variant);
}

export function disposeRockGeometryCache(): void {
  builder.disposeCache();
}
