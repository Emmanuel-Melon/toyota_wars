"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { Canvas } from "@react-three/fiber";
import * as THREE from "three";
import { useFailureSequence } from "@/lib/game/failure-sequence";
import { PerfScope } from "@/feature/debug/components/perf-scope";
import { RendererStatsProbe } from "@/feature/debug/components/renderer-stats-probe";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import {
  clearUnexpectedContextLoss,
  consumeContextLoss,
  expectContextLoss,
  markUnexpectedContextLoss,
  wasUnexpectedContextLoss,
} from "@/feature/debug/webgl-context-loss";
import { usePlayerGates } from "./store/player/player-selectors";
import { useViewport } from "@/context/viewport-context";
import { useMissionSession } from "@/feature/missions/components/mission-session";
import { SceneContent } from "@/feature/scene/components/scene";
import { BloomComposer } from "@/feature/scene/components/bloom-composer";
import { SceneProviders } from "@/feature/scene/scene-providers";

export function Render({ onSceneReady }: { onSceneReady: () => void }) {
  const { runner } = useMissionSession();
  const { paused } = usePlayerGates();
  const { isMobile } = useViewport();
  const failure = useFailureSequence();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (failure.active) {
      canvas.classList.add("canvas-wasted");
    } else {
      // Snap back immediately on restart so desaturation never lingers into a new attempt
      canvas.style.transition = "none";
      canvas.classList.remove("canvas-wasted");
      void canvas.offsetWidth;
      canvas.style.transition = "";
    }
  }, [failure.active]);

  useLayoutEffect(
    () => () => {
      expectContextLoss(canvasRef.current, "render-unmount");
    },
    [],
  );

  return (
    <div
      className="absolute inset-0 cursor-none touch-none [&_canvas]:block [&_canvas]:touch-none"
      aria-label="A quiet procedural Kordofan-inspired plain"
    >
      <Canvas
        ref={canvasRef}
        shadows="percentage"
        dpr={isMobile ? [1, 1.25] : [1, 1.5]}
        frameloop="always"
        gl={{
          powerPreference: "high-performance",
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
          outputColorSpace: THREE.SRGBColorSpace,
        }}
        onCreated={({ gl }) => {
          const canvas = gl.domElement;
          canvasRef.current = canvas;
          if (failure.active) {
            canvas.classList.add("canvas-wasted");
          }

          const onLost = (event: Event) => {
            event.preventDefault();
            const expectedReason = consumeContextLoss(canvas);
            if (expectedReason !== null) {
              perfMetrics.recordEvent(
                `gl.contextLost.expected:${expectedReason}`,
              );
              return;
            }
            markUnexpectedContextLoss(canvas);
            perfMetrics.recordEvent("gl.contextLost.unexpected");
            console.error("[toyota-wars] Unexpected WebGL context lost", event);
          };
          const onRestored = () => {
            perfMetrics.recordEvent("gl.contextRestored");
            if (wasUnexpectedContextLoss(canvas)) {
              console.warn("[toyota-wars] WebGL context restored");
              clearUnexpectedContextLoss(canvas);
            }
          };

          canvas.addEventListener("webglcontextlost", onLost, false);
          canvas.addEventListener("webglcontextrestored", onRestored, false);
        }}
      >
        <PerfScope id="CanvasTree">
          <RendererStatsProbe />
          <SceneProviders
            runner={runner}
            paused={paused}
            onReady={onSceneReady}
          >
            <SceneContent />
            <BloomComposer />
          </SceneProviders>
        </PerfScope>
      </Canvas>
    </div>
  );
}
