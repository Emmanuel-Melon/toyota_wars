import * as THREE from "three";

export type DirtTier = "dusty" | "splattered" | "mud_caked";

export interface VehicleWeatheringOptions {
  // Optional 3-tone painted camo underneath the mud
  camoColorA?: THREE.ColorRepresentation;
  camoColorB?: THREE.ColorRepresentation;
  camoStrength?: number;
  camoScale?: number;
  seed?: number;

  // Lower-body dust + wheel-arch splatter
  dustColor?: THREE.ColorRepresentation;
  dustStrength?: number;
  dustMinY?: number;
  dustMaxY?: number;
  topDustStrength?: number;
  splatterStrength?: number;

  // Full-body smeared mud-slurry camo (0 = none, 0.85..1.0 = Sudan mud-caked look)
  mudCoat?: number;
  mudColorLight?: THREE.ColorRepresentation;
  mudColorDark?: THREE.ColorRepresentation;
  /** Bump relief strength for crusty mud streaks (0.04..0.14). */
  mudBumpScale?: number;

  // Axle positions in Three.js glTF Z (= -Blender Y) for wheel-arch splash arcs
  frontAxleZ?: number;
  rearAxleZ?: number;

  // Use radial local-space dirt for spinning tires/rims (origin at wheel hub)
  wheelMode?: boolean;
}

const NOISE_GLSL = /* glsl */ `
float vehHash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float vehNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);

  float n000 = vehHash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = vehHash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = vehHash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = vehHash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = vehHash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = vehHash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = vehHash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = vehHash31(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float vehFbm3(vec3 p) {
  float value = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    value += amp * vehNoise3(p);
    p = p * 2.03 + vec3(17.1, 31.7, 11.3);
    amp *= 0.5;
  }
  return value;
}

// Splash fan flung aft (-Z in glTF) behind a wheel arch
float vehWheelSplash(vec3 pos, float axleZ) {
  float dz = axleZ - pos.z; // positive = behind the wheel
  float foreAft = smoothstep(-0.28, 0.08, dz) * (1.0 - smoothstep(0.25, 1.05, dz));
  float lowBand = 1.0 - smoothstep(0.45, 1.15, pos.y);
  float outerSide = smoothstep(0.55, 0.80, abs(pos.x));
  return foreAft * lowBand * outerSide;
}
`;

export function attachVehicleWeathering(
  material: THREE.MeshStandardMaterial,
  opts: VehicleWeatheringOptions = {},
): THREE.MeshStandardMaterial {
  const seed = opts.seed ?? 1;
  const seedOffset = new THREE.Vector3(
    ((seed * 13.7) % 97) - 48.5,
    ((seed * 29.3) % 97) - 48.5,
    ((seed * 47.1) % 97) - 48.5,
  );

  const uniforms = {
    uCamoColorA: { value: new THREE.Color(opts.camoColorA ?? "#4d563f") },
    uCamoColorB: { value: new THREE.Color(opts.camoColorB ?? "#7c735a") },
    uCamoStrength: { value: opts.camoStrength ?? 0.0 },
    uCamoScale: { value: opts.camoScale ?? 1.65 },
    uSeedOffset: { value: seedOffset },

    uDustColor: { value: new THREE.Color(opts.dustColor ?? "#bfa57e") },
    uDustStrength: { value: opts.dustStrength ?? 0.65 },
    uDustMinY: { value: opts.dustMinY ?? 0.48 },
    uDustMaxY: { value: opts.dustMaxY ?? 1.12 },
    uTopDustStrength: { value: opts.topDustStrength ?? 0.22 },
    uSplatterStrength: { value: opts.splatterStrength ?? 0.55 },

    uMudCoat: { value: opts.mudCoat ?? 0.0 },
    uMudColorLight: { value: new THREE.Color(opts.mudColorLight ?? "#cbb084") },
    uMudColorDark: { value: new THREE.Color(opts.mudColorDark ?? "#7d6445") },
    uMudBumpScale: { value: opts.mudBumpScale ?? 0.085 },

    uFrontAxleZ: { value: opts.frontAxleZ ?? 1.49 },
    uRearAxleZ: { value: opts.rearAxleZ ?? -1.49 },
    uWheelMode: { value: opts.wheelMode ? 1.0 : 0.0 },
  };

  material.userData.weatheringUniforms = uniforms;
  material.customProgramCacheKey = () => "vehicle_mud_weathering_v2";

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        varying vec3 vVehPos;
        varying vec3 vVehNormal;
        `,
      )
      .replace(
        "#include <begin_vertex>",
        /* glsl */ `
        #include <begin_vertex>
        vVehPos = position;
        vVehNormal = normalize(normal);
        `,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        /* glsl */ `
        #include <common>
        varying vec3 vVehPos;
        varying vec3 vVehNormal;

        uniform vec3 uCamoColorA;
        uniform vec3 uCamoColorB;
        uniform float uCamoStrength;
        uniform float uCamoScale;
        uniform vec3 uSeedOffset;

        uniform vec3 uDustColor;
        uniform float uDustStrength;
        uniform float uDustMinY;
        uniform float uDustMaxY;
        uniform float uTopDustStrength;
        uniform float uSplatterStrength;

        uniform float uMudCoat;
        uniform vec3 uMudColorLight;
        uniform vec3 uMudColorDark;
        uniform float uMudBumpScale;

        uniform float uFrontAxleZ;
        uniform float uRearAxleZ;
        uniform float uWheelMode;
        ${NOISE_GLSL}
        `,
      )
      .replace(
        "#include <color_fragment>",
        /* glsl */ `
        #include <color_fragment>
        vec3 pSeeded = vVehPos + uSeedOffset;
        float vehDirtMask = 0.0;
        float vehMudHeight = 0.0;

        if (uWheelMode > 0.5) {
          // Local-space wheel dirt: clings to tire treads, outer sidewall, and rim dish
          float r = length(vVehPos.yz);
          float treadBand = smoothstep(0.16, 0.36, r);
          float grain = vehFbm3(pSeeded * 9.5);
          float clumps = vehNoise3(pSeeded * 24.0);
          vehDirtMask = clamp(
            (0.28 + 0.65 * treadBand) * (0.55 + 0.65 * grain) * uDustStrength,
            0.0,
            0.88
          );
          vec3 wheelMud = mix(uMudColorDark, uDustColor, smoothstep(0.3, 0.75, grain));
          diffuseColor.rgb = mix(diffuseColor.rgb, wheelMud, vehDirtMask);
          vehMudHeight = vehDirtMask * (0.5 * grain + 0.5 * clumps);
        } else {
          // 1. Optional base painted camo underneath the dirt
          if (uCamoStrength > 0.001) {
            float n1 = vehFbm3(pSeeded * uCamoScale);
            float n2 = vehFbm3((pSeeded + vec3(19.4, -7.2, 13.8)) * (uCamoScale * 1.35));
            float patchA = smoothstep(0.46, 0.56, n1);
            float patchB = smoothstep(0.58, 0.68, n2);
            vec3 camoRgb = mix(diffuseColor.rgb, uCamoColorA, patchA);
            camoRgb = mix(camoRgb, uCamoColorB, patchB * 0.85);
            diffuseColor.rgb = mix(diffuseColor.rgb, camoRgb, uCamoStrength);
          }

          // 2. Lower-body road dust + horizontal-surface desert film
          float dustNoise = vehFbm3(pSeeded * 3.4);
          float fineGrit = vehNoise3(pSeeded * 19.0);
          float hNorm = (vVehPos.y - uDustMinY) / max(0.01, (uDustMaxY - uDustMinY));
          float lowerDust = smoothstep(0.12, 0.88, clamp(1.0 - hNorm + (dustNoise - 0.5) * 0.55, 0.0, 1.0))
            * uDustStrength;
          float topDust = smoothstep(0.55, 0.92, vVehNormal.y)
            * (0.6 + 0.4 * dustNoise)
            * uTopDustStrength;

          // 3. Chunky wheel-arch mud splatter (droplets flung behind front & rear tires)
          float splashZone = max(
            vehWheelSplash(vVehPos, uFrontAxleZ),
            vehWheelSplash(vVehPos, uRearAxleZ)
          );
          // Also hit lower front bumper / nose with road spray
          float noseSplash = smoothstep(1.85, 2.25, vVehPos.z) * (1.0 - smoothstep(0.55, 1.05, vVehPos.y));
          splashZone = max(splashZone, noseSplash * 0.8);

          float droplets = vehNoise3(pSeeded * vec3(16.0, 12.0, 16.0));
          float coarseBlobs = vehFbm3(pSeeded * vec3(7.0, 4.5, 7.0));
          float splatter = smoothstep(0.42, 0.72, coarseBlobs * 0.65 + droplets * 0.55)
            * splashZone
            * uSplatterStrength;

          // 4. Patchy, spread-out mud streaks (broken up so underlying camo always reads)
          float smearMask = 0.0;
          float smearRidges = 0.0;
          if (uMudCoat > 0.001) {
            float isTop = smoothstep(0.45, 0.8, abs(vVehNormal.y));
            vec3 streakCoord = mix(
              pSeeded * vec3(9.0, 2.4, 9.0),
              pSeeded * vec3(5.5, 6.0, 5.5),
              isTop
            );
            float warp = vehFbm3(pSeeded * 3.8) * 1.45;
            float streaks = vehFbm3(streakCoord + vec3(warp, -warp * 0.5, warp * 0.8));
            float crust = vehNoise3(pSeeded * 26.0);

            // Broad patchy breakup mask so mud appears in isolated field-worn areas
            float patchNoise = vehFbm3(pSeeded * 2.2 + vec3(9.2, 4.1, -6.7));
            float patchMask = smoothstep(0.46, 0.76, patchNoise);
            float streakMask = smoothstep(0.44, 0.78, streaks);

            smearMask = clamp(
              uMudCoat * patchMask * (0.45 + 0.75 * streakMask),
              0.0,
              0.55
            );
            smearRidges = streaks * 0.65 + crust * 0.35;
          }

          // Combine layers: darker damp mud in splatters & smear troughs, pale dried clay on crust peaks
          float mudTone = clamp(smearRidges * 0.8 + fineGrit * 0.35 - splatter * 0.35, 0.0, 1.0);
          vec3 mudColor = mix(uMudColorDark, uMudColorLight, smoothstep(0.22, 0.78, mudTone));
          vec3 combinedDirtColor = mix(uDustColor, mudColor, clamp(max(splatter, smearMask) * 1.2, 0.0, 1.0));

          // Cap overall dirt blend so military camo paint & markings are never obscured
          vehDirtMask = clamp(
            max(max(lowerDust, topDust), max(splatter, smearMask)),
            0.0,
            0.58
          );
          diffuseColor.rgb = mix(diffuseColor.rgb, combinedDirtColor, vehDirtMask);

          // Scalar heightfield for crusty bump-normal perturbation
          vehMudHeight = smearMask * smearRidges + splatter * (0.6 + 0.4 * droplets) + lowerDust * fineGrit * 0.25;
        }
        `,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        /* glsl */ `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.97, vehDirtMask * 0.9);
        `,
      )
      .replace(
        "#include <metalnessmap_fragment>",
        /* glsl */ `
        #include <metalnessmap_fragment>
        metalnessFactor *= (1.0 - vehDirtMask * 0.92);
        `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        #include <normal_fragment_maps>
        if (uMudBumpScale > 0.0001 && vehMudHeight > 0.01) {
          vec3 vSigmaX = dFdx(-vViewPosition);
          vec3 vSigmaY = dFdy(-vViewPosition);
          float hDx = dFdx(vehMudHeight) * uMudBumpScale;
          float hDy = dFdy(vehMudHeight) * uMudBumpScale;
          vec3 r1 = cross(vSigmaY, normal);
          vec3 r2 = cross(normal, vSigmaX);
          float fDet = dot(vSigmaX, r1);
          fDet *= (float(gl_FrontFacing) * 2.0 - 1.0);
          if (abs(fDet) > 1e-6) {
            vec3 vGrad = sign(fDet) * (hDx * r1 + hDy * r2);
            normal = normalize(abs(fDet) * normal - vGrad);
          }
        }
        `,
      );
  };

  material.needsUpdate = true;
  return material;
}