import * as THREE from "three";
import type { VehicleTrackSegment } from "../types";

const DEFAULT_MAX_SEGMENTS = 4096;
const DEFAULT_FADE_SECONDS = 24;
const DEFAULT_HALF_WIDTH = 0.35;

export class VehicleTrackDecalBuffer {
  readonly mesh: THREE.Mesh<
    THREE.InstancedBufferGeometry,
    THREE.ShaderMaterial
  >;

  private readonly geometry: THREE.InstancedBufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly start: Float32Array;
  private readonly end: Float32Array;
  private readonly birth: Float32Array;
  private readonly strength: Float32Array;
  private readonly maxSegments: number;
  private cursor = 0;
  private count = 0;

  constructor(
    maxSegments = DEFAULT_MAX_SEGMENTS,
    halfWidth = DEFAULT_HALF_WIDTH,
    fadeSeconds = DEFAULT_FADE_SECONDS,
  ) {
    this.maxSegments = maxSegments;
    this.start = new Float32Array(maxSegments * 3);
    this.end = new Float32Array(maxSegments * 3);
    this.birth = new Float32Array(maxSegments).fill(-1e6);
    this.strength = new Float32Array(maxSegments);

    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(
        [-1, 0, 0, 1, 0, 0, -1, 0, 1, 1, 0, 1],
        3,
      ),
    );
    geometry.setIndex([0, 2, 1, 2, 3, 1]);

    const startAttribute = new THREE.InstancedBufferAttribute(this.start, 3);
    const endAttribute = new THREE.InstancedBufferAttribute(this.end, 3);
    const birthAttribute = new THREE.InstancedBufferAttribute(this.birth, 1);
    const strengthAttribute = new THREE.InstancedBufferAttribute(
      this.strength,
      1,
    );
    for (const attribute of [
      startAttribute,
      endAttribute,
      birthAttribute,
      strengthAttribute,
    ]) {
      attribute.setUsage(THREE.DynamicDrawUsage);
    }
    geometry.setAttribute("aStart", startAttribute);
    geometry.setAttribute("aEnd", endAttribute);
    geometry.setAttribute("aBirth", birthAttribute);
    geometry.setAttribute("aStrength", strengthAttribute);
    geometry.instanceCount = 0;
    this.geometry = geometry;

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: true,
      side: THREE.FrontSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uFadeSeconds: { value: fadeSeconds },
          uHalfWidth: { value: halfWidth },
          uColor: { value: new THREE.Color("#2b2217") },
        },
      ]),
      vertexShader: `
        #include <fog_pars_vertex>
        attribute vec3 aStart;
        attribute vec3 aEnd;
        attribute float aBirth;
        attribute float aStrength;
        uniform float uTime;
        uniform float uFadeSeconds;
        uniform float uHalfWidth;
        varying float vAlpha;
        varying float vSide;

        void main() {
          vec3 point = mix(aStart, aEnd, position.z);
          vec2 delta = aEnd.xz - aStart.xz;
          float lengthSq = dot(delta, delta);
          vec2 side = lengthSq > 0.000001
            ? vec2(-delta.y, delta.x) * inversesqrt(lengthSq)
            : vec2(1.0, 0.0);
          point.xz += side * position.x * uHalfWidth;

          float age = max(0.0, uTime - aBirth);
          vAlpha = clamp(1.0 - age / uFadeSeconds, 0.0, 1.0) * aStrength;
          vSide = position.x;
          vec4 mvPosition = modelViewMatrix * vec4(point, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: `
        #include <fog_pars_fragment>
        uniform vec3 uColor;
        varying float vAlpha;
        varying float vSide;

        void main() {
          float fade = clamp(1.0 - abs(vSide), 0.0, 1.0);
          float alpha = vAlpha * 0.44 * smoothstep(0.0, 0.35, fade);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(uColor, alpha);
          #include <fog_fragment>
        }
      `,
    });

    this.mesh = new THREE.Mesh(geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
  }

  recordSegments(segments: readonly VehicleTrackSegment[], now: number): void {
    if (segments.length === 0) return;

    const startAttribute = this.geometry.attributes
      .aStart as THREE.InstancedBufferAttribute;
    const endAttribute = this.geometry.attributes
      .aEnd as THREE.InstancedBufferAttribute;
    const birthAttribute = this.geometry.attributes
      .aBirth as THREE.InstancedBufferAttribute;
    const strengthAttribute = this.geometry.attributes
      .aStrength as THREE.InstancedBufferAttribute;

    const firstIndex = this.cursor;
    let written = 0;

    for (const segment of segments) {
      if (segment.strength <= 0) continue;
      const index = this.cursor;
      const offset = index * 3;
      this.start[offset] = segment.x0;
      this.start[offset + 1] = segment.y0;
      this.start[offset + 2] = segment.z0;
      this.end[offset] = segment.x1;
      this.end[offset + 1] = segment.y1;
      this.end[offset + 2] = segment.z1;
      this.birth[index] = now;
      this.strength[index] = segment.strength;

      this.cursor = (index + 1) % this.maxSegments;
      if (this.count < this.maxSegments) this.count += 1;
      written += 1;
    }

    if (written === 0) return;

    if (written >= this.maxSegments) {
      startAttribute.addUpdateRange(0, this.maxSegments * 3);
      endAttribute.addUpdateRange(0, this.maxSegments * 3);
      birthAttribute.addUpdateRange(0, this.maxSegments);
      strengthAttribute.addUpdateRange(0, this.maxSegments);
    } else if (firstIndex + written <= this.maxSegments) {
      startAttribute.addUpdateRange(firstIndex * 3, written * 3);
      endAttribute.addUpdateRange(firstIndex * 3, written * 3);
      birthAttribute.addUpdateRange(firstIndex, written);
      strengthAttribute.addUpdateRange(firstIndex, written);
    } else {
      const tail = this.maxSegments - firstIndex;
      const head = written - tail;
      startAttribute.addUpdateRange(firstIndex * 3, tail * 3);
      startAttribute.addUpdateRange(0, head * 3);
      endAttribute.addUpdateRange(firstIndex * 3, tail * 3);
      endAttribute.addUpdateRange(0, head * 3);
      birthAttribute.addUpdateRange(firstIndex, tail);
      birthAttribute.addUpdateRange(0, head);
      strengthAttribute.addUpdateRange(firstIndex, tail);
      strengthAttribute.addUpdateRange(0, head);
    }

    startAttribute.needsUpdate = true;
    endAttribute.needsUpdate = true;
    birthAttribute.needsUpdate = true;
    strengthAttribute.needsUpdate = true;
    this.geometry.instanceCount = this.count;
  }

  setTime(now: number): void {
    this.material.uniforms.uTime.value = now;
  }

  reset(): void {
    this.birth.fill(-1e6);
    this.strength.fill(0);
    this.cursor = 0;
    this.count = 0;
    this.geometry.instanceCount = 0;

    for (const attribute of Object.values(this.geometry.attributes)) {
      const bufferAttribute = attribute as THREE.BufferAttribute;
      bufferAttribute.clearUpdateRanges();
      bufferAttribute.addUpdateRange(
        0,
        bufferAttribute.count * bufferAttribute.itemSize,
      );
      bufferAttribute.needsUpdate = true;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
