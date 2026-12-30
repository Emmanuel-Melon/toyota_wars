"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";

export interface SkyDomeProps {
  zenithColor: string;
  midSkyColor: string;
  horizonSunColor: string;
  horizonAwayColor: string;
  groundColor: string;
  sunGlowColor: string;
  sunGlowIntensity: number;
  sunDirection: readonly [number, number, number];
}

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vDirection;

  void main() {
    vDirection = normalize(position);
    // Strip camera translation so the dome tracks the camera with zero JS overhead,
    // and pin NDC depth to z = w (far plane) for Early-Z rejection behind terrain/props.
    mat4 viewNoTranslation = mat4(mat3(viewMatrix));
    vec4 clipPos = projectionMatrix * viewNoTranslation * vec4(position, 1.0);
    gl_Position = clipPos.xyww;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uZenithColor;
  uniform vec3 uMidSkyColor;
  uniform vec3 uHorizonSunColor;
  uniform vec3 uHorizonAwayColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunGlowColor;
  uniform vec3 uSunDir;
  uniform float uSunGlowIntensity;

  varying vec3 vDirection;

  void main() {
    vec3 dir = normalize(vDirection);
    vec3 sunDir = normalize(uSunDir);

    // Azimuthal warmth toward vs. away from the sun along the horizon band.
    vec2 horizDir = normalize(dir.xz + vec2(1e-5));
    vec2 horizSun = normalize(sunDir.xz + vec2(1e-5));
    float sunAzimuth = clamp(dot(horizDir, horizSun) * 0.5 + 0.5, 0.0, 1.0);
    vec3 horizonColor = mix(
      uHorizonAwayColor,
      uHorizonSunColor,
      smoothstep(0.15, 0.95, sunAzimuth)
    );

    float elev = dir.y;
    vec3 skyColor;
    if (elev >= 0.0) {
      float midT = smoothstep(0.0, 0.28, elev);
      float zenithT = smoothstep(0.16, 0.82, elev);
      skyColor = mix(horizonColor, uMidSkyColor, midT);
      skyColor = mix(skyColor, uZenithColor, zenithT);
    } else {
      float groundT = smoothstep(0.0, -0.22, elev);
      skyColor = mix(horizonColor, uGroundColor, groundT);
    }

    // Mie-like forward scattering around the sun + subtle crisp sun disc.
    float sunDot = max(dot(dir, sunDir), 0.0);
    float horizonMask = smoothstep(-0.08, 0.04, elev);
    float broadGlow = pow(sunDot, 12.0) * 0.42;
    float tightGlow = pow(sunDot, 96.0) * 0.65;
    float sunDisc = smoothstep(0.9985, 0.9995, sunDot) * 1.4;
    skyColor += uSunGlowColor * (broadGlow + tightGlow + sunDisc) * uSunGlowIntensity * horizonMask;

    gl_FragColor = vec4(skyColor, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function SkyDome({
  zenithColor,
  midSkyColor,
  horizonSunColor,
  horizonAwayColor,
  groundColor,
  sunGlowColor,
  sunGlowIntensity,
  sunDirection,
}: SkyDomeProps) {
  const geometry = useMemo(() => new THREE.SphereGeometry(10, 24, 16), []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        side: THREE.BackSide,
        depthWrite: false,
        depthTest: true,
        depthFunc: THREE.LessEqualDepth,
        fog: false,
        uniforms: {
          uZenithColor: { value: new THREE.Color(zenithColor) },
          uMidSkyColor: { value: new THREE.Color(midSkyColor) },
          uHorizonSunColor: { value: new THREE.Color(horizonSunColor) },
          uHorizonAwayColor: { value: new THREE.Color(horizonAwayColor) },
          uGroundColor: { value: new THREE.Color(groundColor) },
          uSunGlowColor: { value: new THREE.Color(sunGlowColor) },
          uSunDir: {
            value: new THREE.Vector3(
              sunDirection[0],
              sunDirection[1],
              sunDirection[2],
            ).normalize(),
          },
          uSunGlowIntensity: { value: sunGlowIntensity },
        },
      }),
    // Uniforms are updated imperatively below to avoid ShaderMaterial recompilation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  useEffect(() => {
    material.uniforms.uZenithColor.value.set(zenithColor);
    material.uniforms.uMidSkyColor.value.set(midSkyColor);
    material.uniforms.uHorizonSunColor.value.set(horizonSunColor);
    material.uniforms.uHorizonAwayColor.value.set(horizonAwayColor);
    material.uniforms.uGroundColor.value.set(groundColor);
    material.uniforms.uSunGlowColor.value.set(sunGlowColor);
    material.uniforms.uSunDir.value
      .set(sunDirection[0], sunDirection[1], sunDirection[2])
      .normalize();
    material.uniforms.uSunGlowIntensity.value = sunGlowIntensity;
  }, [
    groundColor,
    horizonAwayColor,
    horizonSunColor,
    material,
    midSkyColor,
    sunDirection,
    sunGlowColor,
    sunGlowIntensity,
    zenithColor,
  ]);

  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );

  return (
    <mesh
      name="env:skyDome"
      geometry={geometry}
      material={material}
      frustumCulled={false}
      renderOrder={1000}
    />
  );
}
