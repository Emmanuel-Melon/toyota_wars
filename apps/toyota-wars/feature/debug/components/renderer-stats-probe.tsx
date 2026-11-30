"use client";

import { useFrame, useThree } from "@react-three/fiber";
import { perfMetrics } from "../perf-metrics";

export function RendererStatsProbe() {
  const gl = useThree((state) => state.gl);

  useFrame(() => {
    const { render, memory } = gl.info;
    perfMetrics.recordRenderer(
      render.calls,
      render.triangles,
      memory.geometries,
      memory.textures,
    );
  });

  return null;
}
