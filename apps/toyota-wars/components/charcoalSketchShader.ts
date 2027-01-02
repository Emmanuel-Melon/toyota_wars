import * as THREE from 'three';

export interface CharcoalUniforms {
  tDiffuse: { value: THREE.Texture | null };
  uResolution: { value: THREE.Vector2 };
  uDesaturate: { value: number };        // 0..1 (0.82 = gritty war-drama grey)
  uWarmPreserve: { value: number };      // 0..1 (keeps amber sunset, tracers, red markers)
  uHatchStrength: { value: number };     // 0..1 (pencil cross-hatching intensity)
  uHatchScale: { value: number };        // line density (higher = finer strokes)
  uEdgeStrength: { value: number };      // 0..1 (sketchy Sobel ink outlines)
  uEdgeThreshold: { value: number };     // sensitivity for outlines
  uGrainStrength: { value: number };     // subtle charcoal paper texture
  uVignette: { value: number };          // darkened moody corners
  uContrast: { value: number };          // punchy high-contrast lighting
}

export const CharcoalSketchShader = {
  name: 'CharcoalSketchShader',
  uniforms: {
    tDiffuse: { value: null },
    uResolution: {
      value: new THREE.Vector2(
        typeof window !== "undefined" ? window.innerWidth : 1920,
        typeof window !== "undefined" ? window.innerHeight : 1080,
      ),
    },
    uDesaturate: { value: 0.80 },
    uWarmPreserve: { value: 0.75 },
    uHatchStrength: { value: 0.42 },
    uHatchScale: { value: 1.0 },
    uEdgeStrength: { value: 0.55 },
    uEdgeThreshold: { value: 0.14 },
    uGrainStrength: { value: 0.055 },
    uVignette: { value: 0.45 },
    uContrast: { value: 1.15 },
  } as CharcoalUniforms,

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
    uniform float uDesaturate;
    uniform float uWarmPreserve;
    uniform float uHatchStrength;
    uniform float uHatchScale;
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

    float valueNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash(i);
      float b = hash(i + vec2(1.0, 0.0));
      float c = hash(i + vec2(0.0, 1.0));
      float d = hash(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }

    // Procedural hand-drawn pencil stroke layer at a given angle
    float hatchLayer(vec2 fragCoord, float angle, float spacing, float wobbleAmt) {
      float c = cos(angle);
      float s = sin(angle);
      vec2 rot = vec2(c * fragCoord.x - s * fragCoord.y, s * fragCoord.x + c * fragCoord.y);

      // Break up straight lines with low-frequency wobble + graphite grain
      float wobble = (valueNoise(rot * 0.035) - 0.5) * wobbleAmt;
      float strokeWave = sin((rot.x + wobble) * spacing);

      // Vary pressure along the length of each stroke
      float pressure = 0.65 + 0.35 * valueNoise(vec2(rot.x * 0.12, rot.y * 0.025));
      float line = smoothstep(0.35, 0.85, strokeWave) * pressure;
      return line;
    }

    void main() {
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 col = base.rgb;

      // 1. High-contrast charcoal curve
      col = (col - 0.5) * uContrast + 0.5;
      col = max(col, 0.0);

      // 2. Selective desaturation (preserves warm ochre, sunset, fire, tracers & red markers)
      float gray = luma(col);
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float sat = (maxC - minC) / max(maxC, 0.001);
      float warmth = clamp((col.r - col.b) * 1.8, 0.0, 1.0) * smoothstep(0.15, 0.65, sat);

      float effectiveDesat = clamp(uDesaturate * (1.0 - warmth * uWarmPreserve), 0.0, 1.0);
      // Slight warm paper tint on the desaturated base
      vec3 charcoalTone = vec3(gray) * vec3(1.02, 1.00, 0.96);
      col = mix(col, charcoalTone, effectiveDesat);

      // 3. Luminance-driven pencil cross-hatching
      vec2 fc = vUv * uResolution * uHatchScale;
      float hatch = 0.0;

      // Midtones: single diagonal hatch (/)
      if (gray < 0.62) {
        float w1 = smoothstep(0.62, 0.38, gray);
        hatch = max(hatch, hatchLayer(fc, 0.72, 1.05, 5.0) * w1 * 0.65);
      }
      // Shadows: opposing cross-hatch (\)
      if (gray < 0.38) {
        float w2 = smoothstep(0.38, 0.16, gray);
        hatch = max(hatch, hatchLayer(fc, -0.78, 1.15, 4.5) * w2 * 0.85);
      }
      // Deep crevices: steep tight strokes
      if (gray < 0.20) {
        float w3 = smoothstep(0.20, 0.04, gray);
        hatch = max(hatch, hatchLayer(fc, 1.38, 1.35, 3.5) * w3);
      }

      col *= 1.0 - hatch * uHatchStrength;

      // 4. Sketchy Sobel edge outlines
      vec2 texel = 1.0 / uResolution;
      float tl = luma(texture2D(tDiffuse, vUv + texel * vec2(-1.0,  1.0)).rgb);
      float t  = luma(texture2D(tDiffuse, vUv + texel * vec2( 0.0,  1.0)).rgb);
      float tr = luma(texture2D(tDiffuse, vUv + texel * vec2( 1.0,  1.0)).rgb);
      float l  = luma(texture2D(tDiffuse, vUv + texel * vec2(-1.0,  0.0)).rgb);
      float r  = luma(texture2D(tDiffuse, vUv + texel * vec2( 1.0,  0.0)).rgb);
      float bl = luma(texture2D(tDiffuse, vUv + texel * vec2(-1.0, -1.0)).rgb);
      float b  = luma(texture2D(tDiffuse, vUv + texel * vec2( 0.0, -1.0)).rgb);
      float br = luma(texture2D(tDiffuse, vUv + texel * vec2( 1.0, -1.0)).rgb);

      float gx = -tl - 2.0 * l - bl + tr + 2.0 * r + br;
      float gy = -tl - 2.0 * t - tr + bl + 2.0 * b + br;
      float edge = sqrt(gx * gx + gy * gy);

      // Modulate edge with noise so outlines feel sketched rather than clinical
      float edgeNoise = 0.72 + 0.28 * valueNoise(fc * 0.25);
      float inkLine = smoothstep(uEdgeThreshold, uEdgeThreshold + 0.20, edge) * edgeNoise;
      col = mix(col, vec3(0.05, 0.045, 0.04), inkLine * uEdgeStrength);

      // 5. Paper grain & vignette
      float grain = (hash(floor(fc * 0.75)) - 0.5) * uGrainStrength;
      col += grain;

      vec2 centered = vUv - 0.5;
      float vig = smoothstep(0.85, 0.22, dot(centered, centered) * 2.2);
      col *= mix(1.0, vig, uVignette);

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), base.a);
    }
  `,
};