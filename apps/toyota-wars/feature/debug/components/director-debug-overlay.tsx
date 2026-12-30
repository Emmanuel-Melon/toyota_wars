// apps/toyota-wars/feature/debug/components/director-debug-overlay.tsx
"use client";

import { useEffect, useSyncExternalStore } from "react";
import { directorDebug } from "../director-debug";

const STATE_BADGE: Record<string, string> = {
  BUILD_UP: "border-sky-400/50 bg-sky-500/20 text-sky-200",
  PEAK: "border-rose-400/60 bg-rose-500/25 text-rose-200",
  RELAX: "border-emerald-400/50 bg-emerald-500/20 text-emerald-200",
  WAVE_CLEAR: "border-amber-400/50 bg-amber-500/20 text-amber-200",
};

export function DirectorDebugOverlay() {
  const version = useSyncExternalStore(
    directorDebug.subscribe,
    directorDebug.getVersion,
    directorDebug.getVersion,
  );
  const enabled = version >= 0 && directorDebug.isEnabled();

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code !== "F4") return;
      event.preventDefault();
      directorDebug.setEnabled(!directorDebug.isEnabled());
    };
    window.addEventListener("keydown", onKeyDown);
    directorDebug.initializeFromLocation();
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  if (!enabled) return null;

  const report = directorDebug.getReport();
  const dir = report.director;
  const res = report.resolver;

  let validCount = 0;
  let losRejected = 0;
  let clearanceOrSlope = 0;
  if (res) {
    for (const c of res.candidates) {
      if (c.status === "valid" || c.status === "chosen") validCount += 1;
      else if (c.status === "rejected-los") losRejected += 1;
      else if (
        c.status === "rejected-slope" ||
        c.status === "rejected-clearance"
      ) {
        clearanceOrSlope += 1;
      }
    }
  }

  return (
    <div className="pointer-events-none fixed right-3 top-3 z-[100] w-[290px] border border-cyan-300/40 bg-black/88 p-3 font-mono text-[10px] leading-[1.4] text-white shadow-[0_8px_32px_rgba(0,0,0,0.45)]">
      <div className="mb-2 flex items-center justify-between border-b border-cyan-300/25 pb-1">
        <span className="font-bold tracking-[0.18em] text-cyan-300">
          AI DIRECTOR
        </span>
        <span className="text-white/45">F4 HIDE</span>
      </div>

      {!report.active || !dir ? (
        <div className="text-white/50">
          Inactive (load a mission with dynamic director enabled)
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-white/60">STATE</span>
            <span
              className={`border px-1.5 py-0.5 text-[9px] font-bold tracking-[0.12em] ${
                STATE_BADGE[dir.state] ?? "border-white/30 text-white"
              }`}
            >
              {dir.state}
              {dir.stateTimer > 0 ? ` · ${dir.stateTimer.toFixed(1)}s` : ""}
            </span>
          </div>

          <div>
            <div className="mb-0.5 flex items-baseline justify-between">
              <span className="text-white/60">INTENSITY</span>
              <span className="tabular-nums text-amber-200">
                {dir.intensity.toFixed(0)} / 100
              </span>
            </div>
            <div className="relative h-2 w-full overflow-hidden bg-white/10">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-[width] duration-150"
                style={{
                  width: `${Math.min(100, Math.max(0, dir.intensity))}%`,
                }}
              />
              <div
                className="absolute bottom-0 top-0 w-[1px] bg-white/70"
                style={{ left: "80%" }}
              />
            </div>
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-white/60">WAVE / CLEARED</span>
            <span className="tabular-nums text-cyan-200">
              W{dir.waveNumber} · {dir.wavesCleared} cleared
            </span>
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-white/60">THREAT BUDGET</span>
            <span className="tabular-nums text-lime-200">
              {dir.remainingBudget} / {dir.totalThreatBudget}
            </span>
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-white/60">ACTIVE ENEMIES</span>
            <span className="tabular-nums text-sky-200">
              {dir.activeEnemies}
              {report.pendingVehicles > 0
                ? ` (+${report.pendingVehicles} queued)`
                : ""}{" "}
              / {dir.maxActiveEnemies} (floor {dir.minActiveFloor})
            </span>
          </div>

          <div className="flex items-baseline justify-between">
            <span className="text-white/60">RECYCLED</span>
            <span className="tabular-nums text-amber-200">
              {dir.recycledCount}
            </span>
          </div>

          {res && (
            <div className="mt-2 border-t border-white/10 pt-2 space-y-1">
              <div className="flex items-baseline justify-between">
                <span className="font-bold tracking-[0.14em] text-white/70">
                  SPAWN RESOLVER
                </span>
                <span
                  className={
                    res.fallbackActive ? "text-amber-300" : "text-emerald-300"
                  }
                >
                  {res.fallbackActive ? "FALLBACK" : "NORMAL"}
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-white/60">RING / FAILS</span>
                <span className="tabular-nums text-white/80">
                  {res.minDist.toFixed(0)}–{res.maxDist.toFixed(0)}m ·{" "}
                  {res.consecutiveFailures} fails
                </span>
              </div>
              <div className="flex items-baseline justify-between">
                <span className="text-white/60">CANDIDATES</span>
                <span className="tabular-nums text-white/80">
                  <span className="text-emerald-300">{validCount} ok</span> ·{" "}
                  <span className="text-rose-300">{losRejected} los</span> ·{" "}
                  <span className="text-orange-300">
                    {clearanceOrSlope} blk
                  </span>
                </span>
              </div>
              {res.chosen && (
                <div className="flex items-baseline justify-between">
                  <span className="text-white/60">LAST ANCHOR</span>
                  <span className="tabular-nums text-cyan-200">
                    ({res.chosen.x.toFixed(0)}, {res.chosen.z.toFixed(0)})
                    {res.chosen.isAmbush ? " AMBUSH" : ""}
                  </span>
                </div>
              )}
              <div className="pt-0.5 text-[9px] text-white/45">
                Minimap: green=valid · red=LOS · cyan=anchor
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
