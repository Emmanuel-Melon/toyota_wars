"use client";

import {
  Profiler,
  useSyncExternalStore,
  type ProfilerOnRenderCallback,
  type ReactNode,
} from "react";
import { perfMetrics } from "../perf-metrics";

const handleRender: ProfilerOnRenderCallback = (id, _phase, actualDuration) => {
  perfMetrics.recordRender(id, actualDuration);
};

export function PerfScope({ id, children }: { id: string; children: ReactNode }) {
  const version = useSyncExternalStore(
    perfMetrics.subscribe,
    perfMetrics.getVersion,
    perfMetrics.getVersion,
  );
  const enabled = version >= 0 && perfMetrics.isEnabled();

  if (!enabled) return <>{children}</>;

  return (
    <Profiler id={id} onRender={handleRender}>
      {children}
    </Profiler>
  );
}
