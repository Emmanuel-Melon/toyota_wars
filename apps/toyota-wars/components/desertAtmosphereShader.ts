import * as THREE from 'three';

export interface DesertAtmosphereUniforms {
  tDiffuse: { value: THREE.Texture | null };
  uResolution: { value: THREE.Vector2 };
  uTime: { value: number };             // Drives subtle desert heat shimmer
  uWarmth: { value: number };           // 0..1 (golden ochre/saffron highlight tint)
  uShadowTint: { value: number };       // 0..1 (deep umber/twilight-indigo shadows)
  uHeatShimmer: { value: number };      // 0..1 (mirage distortion near the horizon)
  uDustHaze: { value: number };         // 0..1 (sun-bleached atmospheric dust lift)
  uEdgeStrength: { value: number };     // 0..1 (subtle warm sepia silhouette outlines)
  uEdgeThreshold: { value: number };    // Sobel threshold (higher = cleaner sand)
  uGrainStrength: { value: number };    // Fine warm sand/film grain
  uVignette: { value: number };         // Warm dusty corner falloff
  uContrast: { value: number };         // Sun-baked contrast punch
}

export const DesertAtmosphereShader = {
  name: 'DesertAtmosphereShader',
  uniforms: {
    tDiffuse: { value: null },
    uResolution: {
      value: new THREE.Vector2(
        typeof window !== "undefined" ? window.innerWidth : 1920,
        typeof window !== "undefined" ? window.innerHeight : 1080,
      ),
    },
    uTime: { value: 0.0 },
    uWarmth: { value: 0.55 },
    uShadowTint: { value: 0.45 },
    uHeatShimmer: { value: 0.35 },
    uDustHaze: { value: 0.18 },
    uEdgeStrength: { value: 0.28 },
    uEdgeThreshold: { value: 0.22 },
    uGrainStrength: { value: 0.04 },
    uVignette: { value: 0.38 },
    uContrast: { value: 1.10 },
  } as DesertAtmosphereUniforms,

  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,

  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uWarmth;
    uniform float uShadowTint;
    uniform float uHeatShimmer;
    uniform float uDustHaze;
    uniform float uEdgeStrength;
    uniform float uEdgeThreshold;
    uniform float uGrainStrength;
    uniform float uVignette;
    uniform float uContrast;

    varying vec2 vUv;

    float luma(vec3 c) {
      return dot(c, vec3(0.299, 0.587, 0.114));
    }

    float hash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }

    void main() {
      // 1. Subtle animated desert heat shimmer (strongest across the mid-upper horizon)
      vec2 uv = vUv;
      if (uHeatShimmer > 0.001) {
        float horizonMask = smoothstep(0.25, 0.58, uv.y) * smoothstep(0.95, 0.62, uv.y);
        float waveX = sin(uv.y * 55.0 - uTime * 3.8 + uv.x * 12.0);
        float waveY = cos(uv.x * 42.0 - uTime * 2.9);
        uv.x += waveX * 0.0016 * uHeatShimmer * horizonMask;
        uv.y += waveY * 0.0009 * uHeatShimmer * horizonMask;
      }

      vec4 base = texture2D(tDiffuse, uv);
      vec3 col = base.rgb;

      // 2. Sun-baked contrast curve
      col = (col - 0.5) * uContrast + 0.5;
      col = max(col, 0.0);

      // 3. Desert Split-Toning (golden ochre highlights + deep umber/indigo shadows)
      float gray = luma(col);
      vec3 shadowColor = vec3(0.14, 0.11, 0.16);    // Deep desert twilight / burnt umber
      vec3 highlightColor = vec3(1.08, 0.91, 0.68); // Sun-bleached saffron / ochre

      float shadowWeight = smoothstep(0.55, 0.05, gray);
      float highWeight = smoothstep(0.35, 0.95, gray);

      col = mix(col, col * highlightColor + vec3(0.06, 0.03, 0.0), highWeight * uWarmth);
      col = mix(col, mix(col, shadowColor, 0.45), shadowWeight * uShadowTint);

      // 4. Warm atmospheric dust lift (softens harsh blacks like airborne sand)
      vec3 dustColor = vec3(0.76, 0.58, 0.39);
      float dustMask = smoothstep(0.15, 0.85, uv.y) * 0.6 + 0.4;
      col = mix(col, max(col, dustColor * 0.45), uDustHaze * dustMask);

      // 5. Subtle warm sepia ink outlines (defines mudbrick & technical silhouettes)
      if (uEdgeStrength > 0.001) {
        vec2 texel = 1.0 / uResolution;
        float tl = luma(texture2D(tDiffuse, uv + texel * vec2(-1.0,  1.0)).rgb);
        float t  = luma(texture2D(tDiffuse, uv + texel * vec2( 0.0,  1.0)).rgb);
        float tr = luma(texture2D(tDiffuse, uv + texel * vec2( 1.0,  1.0)).rgb);
        float l  = luma(texture2D(tDiffuse, uv + texel * vec2(-1.0,  0.0)).rgb);
        float r  = luma(texture2D(tDiffuse, uv + texel * vec2( 1.0,  0.0)).rgb);
        float bl = luma(texture2D(tDiffuse, uv + texel * vec2(-1.0, -1.0)).rgb);
        float b  = luma(texture2D(tDiffuse, uv + texel * vec2( 0.0, -1.0)).rgb);
        float br = luma(texture2D(tDiffuse, uv + texel * vec2( 1.0, -1.0)).rgb);

        float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
        float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
        float edge = sqrt(gx * gx + gy * gy);

        float ink = smoothstep(uEdgeThreshold, uEdgeThreshold + 0.22, edge);
        vec3 sepiaInk = vec3(0.16, 0.09, 0.05);
        col = mix(col, sepiaInk, ink * uEdgeStrength);
      }

      // 6. Fine warm film/sand grain
      float grain = (hash(floor(uv * uResolution * 0.85) + fract(uTime)) - 0.5) * uGrainStrength;
      col += vec3(grain * 1.1, grain * 0.95, grain * 0.75);

      // 7. Warm sun-baked vignette (deep umber edges instead of pure black)
      vec2 centered = vUv - 0.5;
      float vig = smoothstep(0.90, 0.24, dot(centered, centered) * 2.1);
      vec3 vigTint = mix(vec3(0.22, 0.14, 0.09), vec3(1.0), vig);
      col *= mix(vec3(1.0), vigTint, uVignette);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), base.a);
    }
  `,
};