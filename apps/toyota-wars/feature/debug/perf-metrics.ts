export type PerfStat = {
  samples: number;
  avg: number;
  p50: number;
  p95: number;
  max: number;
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

export type PerfReport = {
  frames: number;
  fps: number;
  frameMs: PerfStat;
  jsMs: PerfStat;
  phases: PerfPhaseStat[];
  renders: PerfRenderStat[];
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
      sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * quantile))];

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
const phases = new Map<string, RingBuffer>();
const renderTotals = new Map<string, { renders: number; totalMs: number }>();
const events = new Map<string, number>();
const listeners = new Set<() => void>();

let report: PerfReport = {
  frames: 0,
  fps: 0,
  frameMs: EMPTY_STAT,
  jsMs: EMPTY_STAT,
  phases: [],
  renders: [],
  events: [],
  spikes: 0,
  lastSpikeMs: 0,
  lastSpikeEvents: [],
};

function notify() {
  version += 1;
  listeners.forEach((listener) => listener());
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
  phases.clear();
  clearWindow();
  report = {
    frames: 0,
    fps: 0,
    frameMs: EMPTY_STAT,
    jsMs: EMPTY_STAT,
    phases: [],
    renders: [],
    events: [],
    spikes: 0,
    lastSpikeMs: 0,
    lastSpikeEvents: [],
  };
}

function buildReport(): PerfReport {
  const frameStat = frameMs.stat();
  const jsStat = jsMs.stat();

  return {
    frames: frameStat.samples,
    fps: frameStat.avg > 0 ? 1000 / frameStat.avg : 0,
    frameMs: frameStat,
    jsMs: jsStat,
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
    notify();
  },
  flush() {
    if (!enabled) return;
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
  recordEvent(name: string, count = 1) {
    if (!enabled || count <= 0) return;
    events.set(name, (events.get(name) ?? 0) + count);
  },
  getFrames: () => frames,
};
