// apps/toyota-wars/feature/scene/components/bloom-composer.tsx
"use client";

import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { TIME_OF_DAY } from "@toyota/missions";
import { useMission } from "@/store/missions/mission-selectors";
import { useViewport } from "@/context/viewport-context";

const BLOOM_THRESHOLD = 1.0;
const BLOOM_STRENGTH_DAY = 0.65;
const BLOOM_STRENGTH_NIGHT = 0.85;
const BLOOM_RADIUS_DAY = 0.4;
const BLOOM_RADIUS_NIGHT = 0.45;

/**
 * Selective HDR Bloom post-processing pipeline (`HalfFloatType` render target +
 * `UnrealBloomPass` at `threshold = 1.0` + `OutputPass` for ACES tone mapping).
 * Normal desert terrain/camo stays <= 1.0 and never glows; only `toneMapped: false`
 * HDR emitters (muzzle flashes & glowing tracers) exceed 1.0 and bloom.
 */
export function BloomComposer() {
  const { gl, scene, camera, size } = useThree();
  const { isMobile } = useViewport();
  const { mission } = useMission();
  const isNight = mission?.timeOfDay === TIME_OF_DAY.NIGHT;

  const { composer, bloomPass, renderPass, outputPass, renderTarget } =
    useMemo(() => {
      const target = new THREE.WebGLRenderTarget(
        Math.max(1, size.width),
        Math.max(1, size.height),
        {
          type: THREE.HalfFloatType,
          samples: isMobile ? 0 : 4,
        },
      );
      const comp = new EffectComposer(gl, target);
      const rPass = new RenderPass(scene, camera);
      const bPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
        BLOOM_STRENGTH_DAY,
        BLOOM_RADIUS_DAY,
        BLOOM_THRESHOLD,
      );
      const oPass = new OutputPass();

      comp.addPass(rPass);
      comp.addPass(bPass);
      comp.addPass(oPass);

      return {
        composer: comp,
        bloomPass: bPass,
        renderPass: rPass,
        outputPass: oPass,
        renderTarget: target,
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gl, isMobile]);

  useEffect(() => {
    renderPass.scene = scene;
    renderPass.camera = camera;
  }, [renderPass, scene, camera]);

  useEffect(() => {
    bloomPass.threshold = BLOOM_THRESHOLD;
    bloomPass.strength = isNight ? BLOOM_STRENGTH_NIGHT : BLOOM_STRENGTH_DAY;
    bloomPass.radius = isNight ? BLOOM_RADIUS_NIGHT : BLOOM_RADIUS_DAY;
  }, [bloomPass, isNight]);

  useEffect(() => {
    const pixelRatio = gl.getPixelRatio();
    composer.setPixelRatio(pixelRatio);
    composer.setSize(Math.max(1, size.width), Math.max(1, size.height));
  }, [composer, gl, size.width, size.height]);

  useEffect(() => {
    return () => {
      composer.dispose();
      bloomPass.dispose();
      outputPass.dispose();
      renderTarget.dispose();
    };
  }, [composer, bloomPass, outputPass, renderTarget]);

  // Priority 1 replaces R3F's default `gl.render(scene, camera)` with zero double-render.
  useFrame((_, delta) => {
    composer.render(delta);
  }, 1);

  return null;
}
