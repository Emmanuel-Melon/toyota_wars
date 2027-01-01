// apps/toyota-wars/feature/effects/components/impact.fx.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { TIME_OF_DAY } from "@toyota/missions";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useGameFrame } from "@/render-loop";
import { useMission } from "@/store/missions/mission-selectors";
import { getCloudTexture, getSoftTexture } from "../explosion-recipe";
import type { EffectProps } from "../effects.types";

const GEYSER_POOL_SIZE = 120;
const SPARK_POOL_SIZE = 120;
const GEYSER_GRAVITY = 18;
const SPARK_GRAVITY = 22;

type GeyserParticle = {
  active: boolean;
  age: number;
  life: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  rotation: number;
  spinSpeed: number;
  startScale: number;
  endScale: number;
  isRock: boolean;
};

type SparkParticle = {
  active: boolean;
  age: number;
  life: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  lengthScale: number;
};

const _pos = new THREE.Vector3();
const _velDir = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _spinQuat = new THREE.Quaternion();
const _matrix = new THREE.Matrix4();
const _UP_Y = new THREE.Vector3(0, 1, 0);
const _Z_AXIS = new THREE.Vector3(0, 0, 1);
const _reflectBase = new THREE.Vector3();
const _tangentA = new THREE.Vector3();
const _tangentB = new THREE.Vector3();
const _rockColor = new THREE.Color("#b5a793");

function sandColorForTimeOfDay(timeOfDay?: string): string {
  if (timeOfDay === TIME_OF_DAY.NIGHT) return "#4a5368";
  if (timeOfDay === TIME_OF_DAY.DUSK || timeOfDay === TIME_OF_DAY.DAWN) {
    return "#c99b6d";
  }
  return "#d7b68a";
}

/**
 * Dual-pool instanced projectile impact FX (2 draw calls total, zero allocations):
 * 1. Terrain / Rock Impacts -> tall desert sand geysers (5-6 puffs, 8-14 m/s up, -18 m/s² gravity)
 * 2. Vehicle Hits -> bright yellow-orange velocity-stretched metallic sparks (10-12 quads, 0.25-0.4s)
 */
export function ImpactFx({ paused }: EffectProps) {
  const { mission } = useMission();

  const geyserMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const sparkMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const geyserCursorRef = useRef(0);
  const sparkCursorRef = useRef(0);

  const geysers = useMemo<GeyserParticle[]>(
    () =>
      Array.from({ length: GEYSER_POOL_SIZE }, () => ({
        active: false,
        age: 0,
        life: 0.8,
        px: 0,
        py: 0,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rotation: 0,
        spinSpeed: 0,
        startScale: 0.55,
        endScale: 2.0,
        isRock: false,
      })),
    [],
  );

  const sparks = useMemo<SparkParticle[]>(
    () =>
      Array.from({ length: SPARK_POOL_SIZE }, () => ({
        active: false,
        age: 0,
        life: 0.32,
        px: 0,
        py: 0,
        pz: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        lengthScale: 1,
      })),
    [],
  );

  // 1. Sand geyser instanced mesh resources
  const { geyserGeo, geyserOpacityAttr, geyserTintAttr } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(1, 1);
    const opacities = new Float32Array(GEYSER_POOL_SIZE);
    const tints = new Float32Array(GEYSER_POOL_SIZE); // 0 = desert sand, 1 = rock dust
    const opAttr = new THREE.InstancedBufferAttribute(opacities, 1);
    const tiAttr = new THREE.InstancedBufferAttribute(tints, 1);
    opAttr.setUsage(THREE.DynamicDrawUsage);
    tiAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aOpacity", opAttr);
    geo.setAttribute("aTint", tiAttr);
    return {
      geyserGeo: geo,
      geyserOpacityAttr: opAttr,
      geyserTintAttr: tiAttr,
    };
  }, []);

  const geyserMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          uMap: { value: getCloudTexture() },
          uSandColor: { value: new THREE.Color("#d7b68a") },
          uRockColor: { value: _rockColor.clone() },
        },
        vertexShader: /* glsl */ `
          attribute float aOpacity;
          attribute float aTint;
          varying vec2 vUv;
          varying float vOpacity;
          varying float vTint;
          void main() {
            vUv = uv;
            vOpacity = aOpacity;
            vTint = aTint;
            #ifdef USE_INSTANCING
              vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
            #else
              vec4 worldPos = modelMatrix * vec4(position, 1.0);
            #endif
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          uniform vec3 uSandColor;
          uniform vec3 uRockColor;
          varying vec2 vUv;
          varying float vOpacity;
          varying float vTint;
          void main() {
            vec4 tex = texture2D(uMap, vUv);
            float alpha = tex.a * vOpacity;
            if (alpha < 0.005) discard;
            vec3 col = mix(uSandColor, uRockColor, vTint);
            gl_FragColor = vec4(col * tex.rgb, alpha);
          }
        `,
      }),
    [],
  );

  // 2. Metallic hit sparks instanced mesh resources (velocity-stretched HDR quads)
  const { sparkGeo, sparkLifeAttr } = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.055, 0.55);
    const lives = new Float32Array(SPARK_POOL_SIZE);
    const attr = new THREE.InstancedBufferAttribute(lives, 1);
    attr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("aLifeNorm", attr);
    return { sparkGeo: geo, sparkLifeAttr: attr };
  }, []);

  const sparkMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: {
          uMap: { value: getSoftTexture() },
        },
        vertexShader: /* glsl */ `
          attribute float aLifeNorm;
          varying vec2 vUv;
          varying float vLifeNorm;
          void main() {
            vUv = uv;
            vLifeNorm = aLifeNorm;
            #ifdef USE_INSTANCING
              vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
            #else
              vec4 worldPos = modelMatrix * vec4(position, 1.0);
            #endif
            gl_Position = projectionMatrix * viewMatrix * worldPos;
          }
        `,
        fragmentShader: /* glsl */ `
          uniform sampler2D uMap;
          varying vec2 vUv;
          varying float vLifeNorm;
          void main() {
            if (vLifeNorm <= 0.001) discard;
            float mask = texture2D(uMap, vUv).a;
            float alpha = mask * vLifeNorm;
            if (alpha < 0.005) discard;
            vec3 hot = vec3(4.2, 3.1, 1.2);
            vec3 ember = vec3(3.0, 0.85, 0.12);
            vec3 col = mix(ember, hot, vLifeNorm);
            gl_FragColor = vec4(col * alpha, alpha);
          }
        `,
      }),
    [],
  );

  useEffect(() => {
    geyserMat.uniforms.uSandColor.value.set(
      sandColorForTimeOfDay(mission?.timeOfDay),
    );
  }, [geyserMat, mission?.timeOfDay]);

  useEffect(
    () => () => {
      geyserGeo.dispose();
      geyserMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
    },
    [geyserGeo, geyserMat, sparkGeo, sparkMat],
  );

  useFxEvent("impact", (event) => {
    if (event.part === "ground" || event.part === "rock") {
      // Terrain / rock missed shot -> narrow vertical desert sand geyser (5-6 puffs)
      const isRock = event.part === "rock";
      const count = 5 + (Math.random() < 0.5 ? 1 : 0);
      for (let i = 0; i < count; i += 1) {
        const p = geysers[geyserCursorRef.current++ % GEYSER_POOL_SIZE];
        const tier = i / Math.max(1, count - 1);
        p.active = true;
        p.age = 0;
        p.life = 0.6 + Math.random() * 0.4; // 0.6s - 1.0s
        p.px = event.point.x + (Math.random() - 0.5) * 0.35;
        p.py = event.point.y + 0.12 + tier * 0.25;
        p.pz = event.point.z + (Math.random() - 0.5) * 0.35;
        // Tight horizontal spread + high upward column velocity (8-14 m/s)
        const spread = isRock ? 2.4 : 1.35;
        p.vx = (Math.random() - 0.5) * spread * 2;
        p.vy = 8.0 + tier * 4.5 + Math.random() * 1.8;
        p.vz = (Math.random() - 0.5) * spread * 2;
        p.rotation = Math.random() * Math.PI * 2;
        p.spinSpeed = (Math.random() - 0.5) * 2.0;
        p.startScale = 0.55 + Math.random() * 0.35;
        p.endScale = 1.65 + Math.random() * 0.75;
        p.isRock = isRock;
      }
      return;
    }

    // Vehicle hit -> 10-12 bright yellow-orange velocity-stretched metallic sparks
    const count = 10 + Math.floor(Math.random() * 3);
    _reflectBase.copy(event.direction).negate().normalize();
    // Build orthonormal tangent basis around reflected normal for cone spread
    if (Math.abs(_reflectBase.y) < 0.92) {
      _tangentA.crossVectors(_reflectBase, _UP_Y).normalize();
    } else {
      _tangentA.set(1, 0, 0);
    }
    _tangentB.crossVectors(_reflectBase, _tangentA).normalize();

    for (let i = 0; i < count; i += 1) {
      const s = sparks[sparkCursorRef.current++ % SPARK_POOL_SIZE];
      s.active = true;
      s.age = 0;
      s.life = 0.25 + Math.random() * 0.15; // 0.25s - 0.40s
      s.px = event.point.x;
      s.py = event.point.y;
      s.pz = event.point.z;

      const speed = 7.5 + Math.random() * 8.5;
      const spreadA = (Math.random() - 0.5) * 1.5;
      const spreadB = (Math.random() - 0.5) * 1.5;
      const upBoost = 0.25 + Math.random() * 0.55;

      _velDir
        .copy(_reflectBase)
        .addScaledVector(_tangentA, spreadA)
        .addScaledVector(_tangentB, spreadB);
      _velDir.y += upBoost;
      _velDir.normalize();

      s.vx = _velDir.x * speed;
      s.vy = _velDir.y * speed;
      s.vz = _velDir.z * speed;
      s.lengthScale = 0.7 + Math.random() * 0.75;
    }
  });

  useFxEvent("clear", () => {
    for (let i = 0; i < GEYSER_POOL_SIZE; i += 1) geysers[i].active = false;
    for (let i = 0; i < SPARK_POOL_SIZE; i += 1) sparks[i].active = false;
    if (geyserMeshRef.current) geyserMeshRef.current.visible = false;
    if (sparkMeshRef.current) sparkMeshRef.current.visible = false;
  });

  useGameFrame((state, delta) => {
    if (paused) return;

    // 1. Update terrain sand geysers
    const geyserMesh = geyserMeshRef.current;
    if (geyserMesh) {
      const camQuat = state.camera.quaternion;
      const opArr = geyserOpacityAttr.array as Float32Array;
      const tintArr = geyserTintAttr.array as Float32Array;
      const airDrag = Math.exp(-1.4 * delta);
      let anyGeyser = false;

      for (let i = 0; i < GEYSER_POOL_SIZE; i += 1) {
        const p = geysers[i];
        if (!p.active) {
          opArr[i] = 0;
          continue;
        }
        p.age += delta;
        const t = p.age / p.life;
        if (t >= 1) {
          p.active = false;
          opArr[i] = 0;
          _scale.set(0, 0, 0);
          _matrix.compose(_pos.set(0, -1000, 0), camQuat, _scale);
          geyserMesh.setMatrixAt(i, _matrix);
          continue;
        }

        anyGeyser = true;
        p.vx *= airDrag;
        p.vz *= airDrag;
        p.vy -= GEYSER_GRAVITY * delta;
        p.px += p.vx * delta;
        p.py += p.vy * delta;
        p.pz += p.vz * delta;
        p.rotation += p.spinSpeed * delta;

        const size = THREE.MathUtils.lerp(
          p.startScale,
          p.endScale,
          Math.pow(t, 0.7),
        );
        const fadeIn = Math.min(1, p.age / 0.04);
        opArr[i] = 0.68 * fadeIn * Math.pow(1 - t, 1.4);
        tintArr[i] = p.isRock ? 1 : 0;

        _spinQuat.setFromAxisAngle(_Z_AXIS, p.rotation);
        _quat.copy(camQuat).multiply(_spinQuat);
        _pos.set(p.px, p.py, p.pz);
        _scale.set(size, size, 1);
        _matrix.compose(_pos, _quat, _scale);
        geyserMesh.setMatrixAt(i, _matrix);
      }

      geyserMesh.visible = anyGeyser;
      if (anyGeyser) {
        geyserMesh.instanceMatrix.needsUpdate = true;
        geyserOpacityAttr.needsUpdate = true;
        geyserTintAttr.needsUpdate = true;
      }
    }

    // 2. Update metallic vehicle hit sparks
    const sparkMesh = sparkMeshRef.current;
    if (sparkMesh) {
      const lifeArr = sparkLifeAttr.array as Float32Array;
      let anySpark = false;

      for (let i = 0; i < SPARK_POOL_SIZE; i += 1) {
        const s = sparks[i];
        if (!s.active) {
          lifeArr[i] = 0;
          continue;
        }
        s.age += delta;
        const t = s.age / s.life;
        if (t >= 1) {
          s.active = false;
          lifeArr[i] = 0;
          _scale.set(0, 0, 0);
          _matrix.compose(_pos.set(0, -1000, 0), _quat.identity(), _scale);
          sparkMesh.setMatrixAt(i, _matrix);
          continue;
        }

        anySpark = true;
        s.vy -= SPARK_GRAVITY * delta;
        s.px += s.vx * delta;
        s.py += s.vy * delta;
        s.pz += s.vz * delta;

        const speedSq = s.vx * s.vx + s.vy * s.vy + s.vz * s.vz;
        if (speedSq > 1e-4) {
          const speed = Math.sqrt(speedSq);
          _velDir.set(s.vx / speed, s.vy / speed, s.vz / speed);
          _quat.setFromUnitVectors(_UP_Y, _velDir);
        } else {
          _quat.identity();
        }

        const remaining = 1 - t;
        lifeArr[i] = remaining * remaining;
        _pos.set(s.px, s.py, s.pz);
        _scale.set(
          1,
          s.lengthScale * (0.45 + remaining * 0.95),
          1,
        );
        _matrix.compose(_pos, _quat, _scale);
        sparkMesh.setMatrixAt(i, _matrix);
      }

      sparkMesh.visible = anySpark;
      if (anySpark) {
        sparkMesh.instanceMatrix.needsUpdate = true;
        sparkLifeAttr.needsUpdate = true;
      }
    }
  }, "vfx");

  return (
    <>
      <instancedMesh
        ref={geyserMeshRef}
        args={[geyserGeo, geyserMat, GEYSER_POOL_SIZE]}
        visible={false}
        frustumCulled={false}
        renderOrder={2}
      />
      <instancedMesh
        ref={sparkMeshRef}
        args={[sparkGeo, sparkMat, SPARK_POOL_SIZE]}
        visible={false}
        frustumCulled={false}
        renderOrder={4}
      />
    </>
  );
}
