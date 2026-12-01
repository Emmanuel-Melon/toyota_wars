"use client";

import { Profiler, type ProfilerOnRenderCallback, type ReactNode } from "react";
import { perfMetrics } from "../perf-metrics";

const handleRender: ProfilerOnRenderCallback = (id, _phase, actualDuration) => {
  if (!perfMetrics.isEnabled()) return;
  perfMetrics.recordRender(id, actualDuration);
};

export function PerfScope({
  id,
  children,
}: {
  id: string;
  children: ReactNode;
}) {
  return (
    <Profiler id={id} onRender={handleRender}>
      {children}
    </Profiler>
  );
}
