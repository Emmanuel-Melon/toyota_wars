"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  perfMetrics,
  type PerfEventStat,
  type PerfSceneGroup,
  type PerfStat,
} from "../perf-metrics";

function formatMs(value: number) {
  return `${value.toFixed(value < 10 ? 1 : 0)}ms`;
}

function formatCount(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 10_000) return `${(value / 1000).toFixed(0)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return value.toFixed(0);
}

function SceneGroupRows({
  groups,
  metric,
}: {
  groups: PerfSceneGroup[];
  metric: "calls" | "triangles";
}) {
  const rows = [...groups]
    .sort((a, b) =>
      metric === "calls"
        ? b.calls + b.shadowCalls - (a.calls + a.shadowCalls)
        : b.triangles + b.shadowTriangles - (a.triangles + a.shadowTriangles),
    )
    .slice(0, 6);
  return (
    <>
      {rows.map((group) => (
        <div
          key={group.name}
          className="flex items-baseline justify-between gap-3"
        >
          <span className="truncate text-white/60">
            {group.name}
            <span className="text-white/35"> ×{group.objects}</span>
          </span>
          <span className="shrink-0 tabular-nums text-sky-200">
            {metric === "calls"
              ? `${group.calls} + ${group.shadowCalls}s`
              : `${formatCount(group.triangles)} + ${formatCount(group.shadowTriangles)}s`}
          </span>
        </div>
      ))}
    </>
  );
}

function StatRow({ label, stat }: { label: string; stat: PerfStat }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="truncate text-white/60">{label}</span>
      <span className="shrink-0 tabular-nums text-lime-200">
        {formatMs(stat.avg)} / {formatMs(stat.p95)} / {formatMs(stat.max)}
      </span>
    </div>
  );
}

function CountRow({ label, stat }: { label: string; stat: PerfStat }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="truncate text-white/60">{label}</span>
      <span className="shrink-0 tabular-nums text-sky-200">
        {stat.avg.toFixed(0)} / {stat.p95.toFixed(0)} / {stat.max.toFixed(0)}
      </span>
    </div>
  );
}

function EventRows({ events }: { events: PerfEventStat[] }) {
  if (events.length === 0) {
    return <div className="text-white/40">none</div>;
  }
  return (
    <>
      {events.map((event) => (
        <div
          key={event.name}
          className="flex items-baseline justify-between gap-3"
        >
          <span className="truncate text-white/60">{event.name}</span>
          <span className="shrink-0 tabular-nums text-amber-200">
            {event.count}
          </span>
        </div>
      ))}
    </>
  );
}

export function PerfOverlay() {
  const version = useSyncExternalStore(
    perfMetrics.subscribe,
    perfMetrics.getVersion,
    perfMetrics.getVersion,
  );
  const enabled = version >= 0 && perfMetrics.isEnabled();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "F3") return;
      event.preventDefault();
      perfMetrics.setEnabled(!perfMetrics.isEnabled());
    };
    window.addEventListener("keydown", onKeyDown);
    perfMetrics.initializeFromLocation();
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    perfMetrics.startRafMonitor();
    const timer = window.setInterval(() => perfMetrics.flush(), 250);
    return () => {
      window.clearInterval(timer);
      perfMetrics.stopRafMonitor();
    };
  }, [enabled]);

  if (!enabled) return null;

  const report = perfMetrics.getReport();

  return (
    <div className="pointer-events-none fixed left-3 top-3 z-[100] max-h-[calc(100vh-24px)] w-[320px] overflow-hidden border border-lime-300/40 bg-black/85 p-3 font-mono text-[10px] leading-[1.35] text-white shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
      <div className="mb-2 flex items-center justify-between border-b border-lime-300/25 pb-1">
        <span className="font-bold tracking-[0.18em] text-lime-300">PERF</span>
        <span className="text-white/45">F3 HIDE</span>
      </div>
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-white/60">RAF FPS / SAMPLES</span>
        <span className="tabular-nums text-lime-200">
          {report.raf.fps.toFixed(0)} / {report.raf.samples}
        </span>
      </div>
      <div className="mb-2 flex items-baseline justify-between text-white/60">
        <span>CANVAS FPS / FRAMES</span>
        <span className="tabular-nums text-lime-200">
          {report.fps.toFixed(0)} / {report.frames}
        </span>
      </div>
      <div className="mb-2 text-white/40">
        {report.raf.width}x{report.raf.height} · DPR {report.raf.dpr.toFixed(2)}{" "}
        · {report.raf.focused ? "focused" : "unfocused"} ·{" "}
        {report.raf.visible ? "visible" : "hidden"}
      </div>
      <div className="space-y-0.5">
        <StatRow label="RAF gap avg/p95/max" stat={report.raf} />
        <StatRow label="canvas frame avg/p95/max" stat={report.frameMs} />
        <StatRow label="phase JS avg/p95/max" stat={report.jsMs} />
        <StatRow label="gl.render CPU" stat={report.renderer.cpuMs} />
        {report.renderer.gpuTimer ? (
          <StatRow label="gl.render GPU" stat={report.renderer.gpuMs} />
        ) : (
          <div className="text-white/40">GPU timer unavailable</div>
        )}
      </div>
      <div className="mt-2 border-t border-white/10 pt-2">
        <div className="mb-1 font-bold tracking-[0.14em] text-white/70">
          PHASES P95
        </div>
        {report.phases.slice(0, 7).map((phase) => (
          <div
            key={phase.name}
            className="flex items-baseline justify-between gap-3"
          >
            <span className="truncate text-white/60">{phase.name}</span>
            <span className="shrink-0 tabular-nums text-lime-200">
              {formatMs(phase.stat.p95)}
            </span>
          </div>
        ))}
        {report.phases.length === 0 && (
          <div className="text-white/40">collecting...</div>
        )}
      </div>
      <div className="mt-2 border-t border-white/10 pt-2">
        <div className="mb-1 font-bold tracking-[0.14em] text-white/70">
          RENDERS / SEC
        </div>
        {report.renders.slice(0, 5).map((scope) => (
          <div
            key={scope.name}
            className="flex items-baseline justify-between gap-3"
          >
            <span className="truncate text-white/60">{scope.name}</span>
            <span className="shrink-0 tabular-nums text-sky-200">
              {scope.renders} · {formatMs(scope.avgMs)}
            </span>
          </div>
        ))}
        {report.renders.length === 0 && (
          <div className="text-white/40">collecting...</div>
        )}
      </div>
      <div className="mt-2 border-t border-white/10 pt-2">
        <div className="mb-1 font-bold tracking-[0.14em] text-white/70">
          DRAW CALLS / TRIANGLES AVG-P95-MAX
        </div>
        <CountRow label="gl calls" stat={report.renderer.calls} />
        <CountRow label="triangles" stat={report.renderer.triangles} />
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-white/60">geo / tex</span>
          <span className="tabular-nums text-sky-200">
            {report.renderer.geometries} / {report.renderer.textures}
          </span>
        </div>
      </div>
      {report.scene && (
        <div className="mt-2 border-t border-white/10 pt-2">
          <div className="mb-1 font-bold tracking-[0.14em] text-white/70">
            SCENE (MAIN + SHADOW)
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-white/60">calls</span>
            <span className="tabular-nums text-sky-200">
              {report.scene.calls} + {report.scene.shadowCalls}s
            </span>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-white/60">triangles</span>
            <span className="tabular-nums text-sky-200">
              {formatCount(report.scene.triangles)} +{" "}
              {formatCount(report.scene.shadowTriangles)}s
            </span>
          </div>
          <div className="mt-1 text-white/45">top by calls</div>
          <SceneGroupRows groups={report.scene.groups} metric="calls" />
          <div className="mt-1 text-white/45">top by triangles</div>
          <SceneGroupRows groups={report.scene.groups} metric="triangles" />
        </div>
      )}
      <div className="mt-2 border-t border-white/10 pt-2">
        <div className="mb-1 flex items-baseline justify-between">
          <span className="font-bold tracking-[0.14em] text-white/70">
            EVENTS / 250MS
          </span>
          <span className="tabular-nums text-amber-200">
            {report.spikes} spikes · {report.longTasks.count} long
          </span>
        </div>
        <EventRows events={report.events} />
      </div>
      {report.lastSpike && (
        <div className="mt-2 border-t border-amber-300/25 pt-2">
          <div className="mb-1 text-amber-200">
            LAST SPIKE {formatMs(report.lastSpike.frameMs)}
          </div>
          <div className="mb-1 text-white/50">
            js {formatMs(report.lastSpike.jsMs)} · cpu{" "}
            {formatMs(report.lastSpike.renderCpuMs)} · gpu{" "}
            {formatMs(report.lastSpike.gpuMs)} · long{" "}
            {formatMs(report.lastSpike.longTaskMs)}
          </div>
          <EventRows events={report.lastSpike.events} />
        </div>
      )}
    </div>
  );
}
