"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import type * as THREE from "three";
import { perfMetrics } from "../perf-metrics";
import { collectSceneBreakdown } from "../scene-breakdown";

const BREAKDOWN_INTERVAL_MS = 1000;
const MAX_PENDING_QUERIES = 4;

type GpuTimer = {
  begin(): void;
  end(): void;
  poll(onResult: (ms: number) => void): void;
  dispose(): void;
};

/**
 * Wraps `gl.render()` in a TIME_ELAPSED query. Most Mac/ANGLE builds do not
 * expose the extension; in that case this returns null and only CPU time is
 * reported.
 */
function createGpuTimer(
  context: WebGLRenderingContext | WebGL2RenderingContext,
): GpuTimer | null {
  if (
    typeof WebGL2RenderingContext === "undefined" ||
    !(context instanceof WebGL2RenderingContext)
  ) {
    return null;
  }
  const gl = context;
  const ext = gl.getExtension("EXT_disjoint_timer_query_webgl2") as {
    TIME_ELAPSED_EXT: number;
    GPU_DISJOINT_EXT: number;
  } | null;
  if (!ext) return null;

  const pending: WebGLQuery[] = [];
  let active: WebGLQuery | null = null;

  return {
    begin() {
      if (active || pending.length >= MAX_PENDING_QUERIES) return;
      const query = gl.createQuery();
      if (!query) return;
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
      active = query;
    },
    end() {
      if (!active) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push(active);
      active = null;
    },
    poll(onResult) {
      while (pending.length > 0) {
        const query = pending[0];
        if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) break;
        const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
        const ns = gl.getQueryParameter(query, gl.QUERY_RESULT) as number;
        pending.shift();
        gl.deleteQuery(query);
        if (!disjoint) onResult(ns / 1e6);
      }
    },
    dispose() {
      if (active) {
        gl.endQuery(ext.TIME_ELAPSED_EXT);
        gl.deleteQuery(active);
        active = null;
      }
      for (const query of pending) gl.deleteQuery(query);
      pending.length = 0;
    },
  };
}

type SceneRenderHook = THREE.Object3D["onBeforeRender"];

export function RendererStatsProbe() {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const gpuTimerRef = useRef<GpuTimer | null>(null);
  const lastBreakdownAt = useRef(0);

  useEffect(() => {
    const gpuTimer = createGpuTimer(gl.getContext());
    gpuTimerRef.current = gpuTimer;
    perfMetrics.setGpuTimerAvailable(gpuTimer !== null);

    const previousBefore = scene.onBeforeRender;
    const previousAfter = scene.onAfterRender;
    let renderStart = 0;
    let depth = 0;

    const onBefore: SceneRenderHook = function (this: THREE.Object3D, ...args) {
      previousBefore.apply(this, args);
      depth += 1;
      if (depth !== 1 || !perfMetrics.isEnabled()) return;
      renderStart = performance.now();
      gpuTimer?.begin();
    };
    const onAfter: SceneRenderHook = function (this: THREE.Object3D, ...args) {
      previousAfter.apply(this, args);
      depth = Math.max(0, depth - 1);
      if (depth !== 0 || renderStart === 0) return;
      gpuTimer?.end();
      perfMetrics.recordRenderCpu(performance.now() - renderStart);
      renderStart = 0;
    };

    scene.onBeforeRender = onBefore;
    scene.onAfterRender = onAfter;

    return () => {
      scene.onBeforeRender = previousBefore;
      scene.onAfterRender = previousAfter;
      gpuTimer?.dispose();
      gpuTimerRef.current = null;
    };
  }, [gl, scene]);

  useFrame(() => {
    if (!perfMetrics.isEnabled()) return;

    // info reflects the previous gl.render() (this runs before R3F renders).
    const { render, memory } = gl.info;
    perfMetrics.recordRenderer(
      render.calls,
      render.triangles,
      memory.geometries,
      memory.textures,
    );

    gpuTimerRef.current?.poll(perfMetrics.recordRenderGpu);

    const now = performance.now();
    if (now - lastBreakdownAt.current >= BREAKDOWN_INTERVAL_MS) {
      lastBreakdownAt.current = now;
      perfMetrics.setSceneBreakdown(collectSceneBreakdown(scene, camera));
    }
  });

  return null;
}
