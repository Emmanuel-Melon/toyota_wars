export type PerfStat = {
  samples: number;
  avg: number;
  p50: number;
  p95: number;
  max: number;
};

export type PerfRafReport = PerfStat & {
  fps: number;
  focused: boolean;
  visible: boolean;
  dpr: number;
  width: number;
  height: number;
};

export type PerfPhaseStat = {
  name: string;
  stat: PerfStat;
};

export type PerfRenderStat = {
  name: string;
  renders: number;
  totalMs: number;
  avgMs: number;
};

export type PerfEventStat = {
  name: string;
  count: number;
};

export type PerfRendererReport = {
  /** Includes the shadow-map pass (three >= r15x resets info before shadows). */
  calls: PerfStat;
  triangles: PerfStat;
  geometries: number;
  textures: number;
  /** CPU time spent inside `gl.render()` (scene traversal, culling, draw submission). */
  cpuMs: PerfStat;
  /** GPU time for `gl.render()` via EXT_disjoint_timer_query_webgl2, when available. */
  gpuMs: PerfStat;
  gpuTimer: boolean;
};

export type PerfSceneGroup = {
  name: string;
  objects: number;
  calls: number;
  triangles: number;
  shadowCalls: number;
  shadowTriangles: number;
};

export type PerfSceneBreakdown = {
  calls: number;
  triangles: number;
  shadowCalls: number;
  shadowTriangles: number;
  culledObjects: number;
  groups: PerfSceneGroup[];
};

export type PerfSpikeReport = {
  frameMs: number;
  /** Game-phase JS of the frame that ended the gap. */
  jsMs: number;
  /** Last measured `gl.render()` CPU time before the spike. */
  renderCpuMs: number;
  /** Last resolved GPU time before the spike (0 when unsupported). */
  gpuMs: number;
  /** Longest main-thread long task observed during the gap. */
  longTaskMs: number;
  /** Events recorded since the previous frame (not the whole flush window). */
  events: PerfEventStat[];
};

export type PerfReport = {
  frames: number;
  fps: number;
  frameMs: PerfStat;
  jsMs: PerfStat;
  raf: PerfRafReport;
  phases: PerfPhaseStat[];
  renders: PerfRenderStat[];
  renderer: PerfRendererReport;
  events: PerfEventStat[];
  spikes: number;
  lastSpike: PerfSpikeReport | null;
  longTasks: { count: number; maxMs: number };
  scene: PerfSceneBreakdown | null;
};

const EMPTY_STAT: PerfStat = Object.freeze({
  samples: 0,
  avg: 0,
  p50: 0,
  p95: 0,
  max: 0,
});

/**
 * A "spike" is a frame that missed at least two extra vsyncs at 60Hz.
 * The old 25ms threshold flagged every frame of a GPU-bound 36fps session,
 * which made the counter meaningless.
 */
const SPIKE_MS = 50;

class RingBuffer {
  private values: Float32Array;
  private index = 0;
  private count = 0;

  constructor(private capacity = 240) {
    this.values = new Float32Array(capacity);
  }

  push(value: number) {
    this.values[this.index] = value;
    this.index = (this.index + 1) % this.capacity;
    if (this.count < this.capacity) this.count += 1;
  }

  last(): number {
    if (this.count === 0) return 0;
    return this.values[(this.index - 1 + this.capacity) % this.capacity];
  }

  stat(): PerfStat {
    if (this.count === 0) return EMPTY_STAT;

    const sorted = new Array<number>(this.count);
    let total = 0;
    let max = 0;

    for (let i = 0; i < this.count; i += 1) {
      const value = this.values[i];
      sorted[i] = value;
      total += value;
      if (value > max) max = value;
    }

    sorted.sort((a, b) => a - b);
    const pick = (quantile: number) =>
      sorted[
        Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * quantile))
      ];

    return {
      samples: this.count,
      avg: total / this.count,
      p50: pick(0.5),
      p95: pick(0.95),
      max,
    };
  }
}

let enabled = false;
let unlocked = process.env.NODE_ENV !== "production";
let version = 0;
let frames = 0;
let spikes = 0;
let lastSpike: PerfSpikeReport | null = null;
let frameMs = new RingBuffer();
let jsMs = new RingBuffer();
let rafGap = new RingBuffer();
let rendererCalls = new RingBuffer();
let rendererTriangles = new RingBuffer();
let renderCpuMs = new RingBuffer();
let renderGpuMs = new RingBuffer();
let gpuTimer = false;
let rendererMeta = { geometries: 0, textures: 0 };
let sceneBreakdown: PerfSceneBreakdown | null = null;
let longTaskCount = 0;
let longTaskMaxMs = 0;
let gapLongTaskMs = 0;
let longTaskObserver: PerformanceObserver | null = null;
let rafHandle: number | null = null;
let rafLast = 0;
let rafMeta = {
  focused: true,
  visible: true,
  dpr: 1,
  width: 0,
  height: 0,
};
const phases = new Map<string, RingBuffer>();
const renderTotals = new Map<string, { renders: number; totalMs: number }>();
const events = new Map<string, number>();
const frameEvents = new Map<string, number>();
const listeners = new Set<() => void>();

function emptyRaf(): PerfRafReport {
  return {
    ...EMPTY_STAT,
    fps: 0,
    focused: true,
    visible: true,
    dpr: 1,
    width: 0,
    height: 0,
  };
}

function emptyRenderer(): PerfRendererReport {
  return {
    calls: EMPTY_STAT,
    triangles: EMPTY_STAT,
    geometries: 0,
    textures: 0,
    cpuMs: EMPTY_STAT,
    gpuMs: EMPTY_STAT,
    gpuTimer: false,
  };
}

function emptyReport(): PerfReport {
  return {
    frames: 0,
    fps: 0,
    frameMs: EMPTY_STAT,
    jsMs: EMPTY_STAT,
    raf: emptyRaf(),
    phases: [],
    renders: [],
    renderer: emptyRenderer(),
    events: [],
    spikes: 0,
    lastSpike: null,
    longTasks: { count: 0, maxMs: 0 },
    scene: null,
  };
}

let report: PerfReport = emptyReport();

function notify() {
  version += 1;
  listeners.forEach((listener) => listener());
}

function refreshRafMeta() {
  if (typeof window === "undefined") return;
  const canvas = document.querySelector("canvas");
  rafMeta = {
    focused: document.hasFocus(),
    visible: document.visibilityState === "visible",
    dpr: window.devicePixelRatio || 1,
    width: canvas?.width ?? 0,
    height: canvas?.height ?? 0,
  };
}

function rafTick(timestamp: number) {
  if (!enabled) {
    rafHandle = null;
    return;
  }
  if (rafLast > 0) {
    const gap = timestamp - rafLast;
    if (gap > 0 && gap < 5000) rafGap.push(gap);
  }
  rafLast = timestamp;
  rafHandle = requestAnimationFrame(rafTick);
}

function startLongTaskObserver() {
  if (longTaskObserver || typeof PerformanceObserver === "undefined") return;
  const supported = PerformanceObserver.supportedEntryTypes ?? [];
  if (!supported.includes("longtask")) return;
  longTaskObserver = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      longTaskCount += 1;
      if (entry.duration > longTaskMaxMs) longTaskMaxMs = entry.duration;
      if (entry.duration > gapLongTaskMs) gapLongTaskMs = entry.duration;
    }
  });
  longTaskObserver.observe({ type: "longtask", buffered: false });
}

function stopLongTaskObserver() {
  longTaskObserver?.disconnect();
  longTaskObserver = null;
}

function startRafMonitor() {
  if (!enabled || rafHandle !== null || typeof window === "undefined") return;
  rafLast = 0;
  refreshRafMeta();
  startLongTaskObserver();
  rafHandle = requestAnimationFrame(rafTick);
}

function stopRafMonitor() {
  stopLongTaskObserver();
  if (rafHandle === null || typeof window === "undefined") return;
  cancelAnimationFrame(rafHandle);
  rafHandle = null;
}

function clearWindow() {
  events.clear();
  renderTotals.clear();
  spikes = 0;
  longTaskCount = 0;
  longTaskMaxMs = 0;
}

function snapshotMap(source: Map<string, number>, limit = 8): PerfEventStat[] {
  return Array.from(source, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit);
}

function reset() {
  frames = 0;
  frameMs = new RingBuffer();
  jsMs = new RingBuffer();
  rafGap = new RingBuffer();
  rendererCalls = new RingBuffer();
  rendererTriangles = new RingBuffer();
  renderCpuMs = new RingBuffer();
  renderGpuMs = new RingBuffer();
  rendererMeta = { geometries: 0, textures: 0 };
  sceneBreakdown = null;
  lastSpike = null;
  gapLongTaskMs = 0;
  rafLast = 0;
  phases.clear();
  frameEvents.clear();
  clearWindow();
  refreshRafMeta();
  report = emptyReport();
}

function buildReport(): PerfReport {
  const frameStat = frameMs.stat();
  const jsStat = jsMs.stat();
  const rafStat = rafGap.stat();
  const raf: PerfRafReport = {
    ...rafStat,
    fps: rafStat.avg > 0 ? 1000 / rafStat.avg : 0,
    ...rafMeta,
  };

  return {
    frames: frameStat.samples,
    fps: frameStat.avg > 0 ? 1000 / frameStat.avg : 0,
    frameMs: frameStat,
    jsMs: jsStat,
    raf,
    phases: Array.from(phases, ([name, buffer]) => ({
      name,
      stat: buffer.stat(),
    })).sort((a, b) => b.stat.p95 - a.stat.p95),
    renders: Array.from(renderTotals, ([name, totals]) => ({
      name,
      renders: totals.renders,
      totalMs: totals.totalMs,
      avgMs: totals.renders > 0 ? totals.totalMs / totals.renders : 0,
    })).sort((a, b) => b.totalMs - a.totalMs),
    renderer: {
      calls: rendererCalls.stat(),
      triangles: rendererTriangles.stat(),
      ...rendererMeta,
      cpuMs: renderCpuMs.stat(),
      gpuMs: renderGpuMs.stat(),
      gpuTimer,
    },
    events: snapshotMap(events),
    spikes,
    lastSpike,
    longTasks: { count: longTaskCount, maxMs: longTaskMaxMs },
    scene: sceneBreakdown,
  };
}

export const perfMetrics = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  getVersion: () => version,
  isEnabled: () => enabled,
  getReport: () => report,
  initializeFromLocation() {
    if (typeof window === "undefined") return;
    const flag = new URLSearchParams(window.location.search).get("perf");
    if (flag !== null && flag !== "0" && flag !== "false") {
      unlocked = true;
      perfMetrics.setEnabled(true);
    }
  },
  setEnabled(next: boolean) {
    if (next && !unlocked) return;
    if (enabled === next) return;
    enabled = next;
    if (enabled) reset();
    else stopRafMonitor();
    notify();
  },
  startRafMonitor,
  stopRafMonitor,
  resetStats() {
    reset();
    notify();
  },
  flush() {
    if (!enabled) return;
    refreshRafMeta();
    report = buildReport();
    clearWindow();
    notify();
  },
  recordFrame(deltaMs: number, jsDurationMs: number) {
    if (!enabled) return;
    const frameDuration = Math.min(Math.max(deltaMs, 0), 1000);
    const js = Math.max(jsDurationMs, 0);
    frameMs.push(frameDuration);
    jsMs.push(js);
    frames += 1;
    if (frameDuration > SPIKE_MS) {
      spikes += 1;
      lastSpike = {
        frameMs: frameDuration,
        jsMs: js,
        renderCpuMs: renderCpuMs.last(),
        gpuMs: renderGpuMs.last(),
        longTaskMs: gapLongTaskMs,
        events: snapshotMap(frameEvents),
      };
    }
    frameEvents.clear();
    gapLongTaskMs = 0;
  },
  recordPhase(name: string, durationMs: number) {
    if (!enabled) return;
    let buffer = phases.get(name);
    if (!buffer) {
      buffer = new RingBuffer();
      phases.set(name, buffer);
    }
    buffer.push(Math.max(durationMs, 0));
  },
  recordRender(name: string, durationMs: number) {
    if (!enabled) return;
    const totals = renderTotals.get(name) ?? { renders: 0, totalMs: 0 };
    totals.renders += 1;
    totals.totalMs += Math.max(durationMs, 0);
    renderTotals.set(name, totals);
  },
  recordRenderer(
    calls: number,
    triangles: number,
    geometries: number,
    textures: number,
  ) {
    if (!enabled) return;
    rendererCalls.push(Math.max(calls, 0));
    rendererTriangles.push(Math.max(triangles, 0));
    rendererMeta = { geometries, textures };
  },
  recordRenderCpu(durationMs: number) {
    if (!enabled) return;
    renderCpuMs.push(Math.max(durationMs, 0));
  },
  recordRenderGpu(durationMs: number) {
    if (!enabled) return;
    renderGpuMs.push(Math.max(durationMs, 0));
  },
  setGpuTimerAvailable(available: boolean) {
    gpuTimer = available;
  },
  setSceneBreakdown(breakdown: PerfSceneBreakdown) {
    if (!enabled) return;
    sceneBreakdown = breakdown;
  },
  recordEvent(name: string, count = 1) {
    if (!enabled || count <= 0) return;
    events.set(name, (events.get(name) ?? 0) + count);
    frameEvents.set(name, (frameEvents.get(name) ?? 0) + count);
  },
  getFrames: () => frames,
};
