"use client";

import { useEffect } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { PerfScope } from "@/feature/debug/components/perf-scope";
import { usePlayer } from "@/context/player-context";
import { useViewport } from "@/context/viewport-context";
import { useMissionSession } from "@/feature/missions/components/mission-session";
import { SceneContent } from "@/feature/scene/components/scene";
import { SceneProviders } from "@/feature/scene/scene-providers";

function DemandInvalidator({ active }: { active: boolean }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    if (!active) invalidate();
  }, [active, invalidate]);

  return null;
}

export function Render({
  onSceneReady,
  active,
}: {
  onSceneReady: () => void;
  active: boolean;
}) {
  const { runner } = useMissionSession();
  const { paused } = usePlayer();
  const { isMobile } = useViewport();

  return (
    <div
      className="absolute inset-0 cursor-none touch-none [&_canvas]:block [&_canvas]:touch-none"
      aria-label="A quiet procedural Kordofan-inspired plain"
    >
      <Canvas
        shadows="percentage"
        dpr={isMobile ? [1, 1.25] : [1, 1.5]}
        frameloop={active ? "always" : "demand"}
        gl={{ logarithmicDepthBuffer: true }}
        style={{
          visibility: active ? "visible" : "hidden",
          pointerEvents: active ? "auto" : "none",
        }}
      >
        <PerfScope id="CanvasTree">
          <DemandInvalidator active={active} />
          <SceneProviders runner={runner} paused={paused} onReady={onSceneReady}>
            <SceneContent />
          </SceneProviders>
        </PerfScope>
      </Canvas>
    </div>
  );
}
