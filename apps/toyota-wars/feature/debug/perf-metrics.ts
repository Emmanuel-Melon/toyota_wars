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
  calls: PerfStat;
  triangles: PerfStat;
  geometries: number;
  textures: number;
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
  lastSpikeMs: number;
  lastSpikeEvents: PerfEventStat[];
};

const EMPTY_STAT: PerfStat = Object.freeze({
  samples: 0,
  avg: 0,
  p50: 0,
  p95: 0,
  max: 0,
});

const SPIKE_MS = 25;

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
let lastSpikeMs = 0;
let lastSpikeEvents: PerfEventStat[] = [];
let frameMs = new RingBuffer();
let jsMs = new RingBuffer();
let rafGap = new RingBuffer();
let rendererCalls = new RingBuffer();
let rendererTriangles = new RingBuffer();
let rendererMeta = { geometries: 0, textures: 0 };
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
  };
}

let report: PerfReport = {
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
  lastSpikeMs: 0,
  lastSpikeEvents: [],
};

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

function startRafMonitor() {
  if (!enabled || rafHandle !== null || typeof window === "undefined") return;
  rafLast = 0;
  refreshRafMeta();
  rafHandle = requestAnimationFrame(rafTick);
}

function stopRafMonitor() {
  if (rafHandle === null || typeof window === "undefined") return;
  cancelAnimationFrame(rafHandle);
  rafHandle = null;
}

function clearWindow() {
  events.clear();
  renderTotals.clear();
  spikes = 0;
  lastSpikeMs = 0;
  lastSpikeEvents = [];
}

function snapshotEvents(limit = 8): PerfEventStat[] {
  return Array.from(events, ([name, count]) => ({ name, count }))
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
  rendererMeta = { geometries: 0, textures: 0 };
  rafLast = 0;
  phases.clear();
  clearWindow();
  refreshRafMeta();
  report = {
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
    lastSpikeMs: 0,
    lastSpikeEvents: [],
  };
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
    },
    events: snapshotEvents(),
    spikes,
    lastSpikeMs,
    lastSpikeEvents,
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
    frameMs.push(frameDuration);
    jsMs.push(Math.max(jsDurationMs, 0));
    frames += 1;
    if (frameDuration > SPIKE_MS) {
      spikes += 1;
      lastSpikeMs = frameDuration;
      lastSpikeEvents = snapshotEvents();
    }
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
  recordEvent(name: string, count = 1) {
    if (!enabled || count <= 0) return;
    events.set(name, (events.get(name) ?? 0) + count);
  },
  getFrames: () => frames,
};
