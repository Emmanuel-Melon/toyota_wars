"use client";

import { useThree } from "@react-three/fiber";
import { useRef, type RefObject } from "react";
import { useGameFrame } from "@/render-loop";
import { projectWorldToScreen, type ScreenPosition } from "@toyota/combat";
import {
  usePlayerAim,
  usePlayerFrameRefs,
} from "@/store/player/player-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { useAimControls } from "@/hooks/use-aim-controls";
import { cn } from "@/lib/utils";
import { EnemyMarkerLayer } from "../../combat/components/enemy-marker";
import { SalvageMarkerLayer } from "../../combat/components/wreck-markers";
import styles from "./scene-reticle.module.css";

let reticleElement: HTMLDivElement | null = null;
const screenPosition: ScreenPosition = { x: 0, y: 0, visible: false };

export function SceneReticle({
  containerRef,
}: {
  containerRef: RefObject<HTMLElement | null>;
}) {
  const { aimRef } = usePlayerFrameRefs();
  const { aimMode } = usePlayerAim();
  const reticleRef = useRef<HTMLDivElement>(null);
  useAimControls(aimRef, containerRef);

  return (
    <>
      <div
        ref={(element) => {
          reticleRef.current = element;
          reticleElement = element;
        }}
        className={cn(
          "pointer-events-none absolute top-0 left-0 z-10 -translate-x-1/2 -translate-y-1/2 font-mono select-none",
          aimMode === "auto" && styles.locked,
        )}
        aria-hidden="true"
      >
        <div className="relative h-16 w-16">
          {/* Crosshair ticks */}
          <span className="absolute top-0 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-lime-400/85 shadow-[0_0_6px_rgba(163,230,53,0.45)]" />
          <span className="absolute bottom-0 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-lime-400/85 shadow-[0_0_6px_rgba(163,230,53,0.45)]" />
          <span className="absolute top-1/2 left-0 h-0.5 w-4 -translate-y-1/2 bg-lime-400/85 shadow-[0_0_6px_rgba(163,230,53,0.45)]" />
          <span className="absolute top-1/2 right-0 h-0.5 w-4 -translate-y-1/2 bg-lime-400/85 shadow-[0_0_6px_rgba(163,230,53,0.45)]" />

          {/* Inner target lock corner brackets */}
          <div className="pointer-events-none absolute top-1/2 left-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2">
            <span className="absolute top-0 left-0 h-2 w-2 border-t-2 border-l-2 border-lime-300/90" />
            <span className="absolute top-0 right-0 h-2 w-2 border-t-2 border-r-2 border-lime-300/90" />
            <span className="absolute bottom-0 left-0 h-2 w-2 border-b-2 border-l-2 border-lime-300/90" />
            <span className="absolute bottom-0 right-0 h-2 w-2 border-b-2 border-r-2 border-lime-300/90" />
          </div>

          {/* Center aim cross */}
          <span className="absolute top-1/2 left-1/2 h-2 w-px -translate-x-1/2 -translate-y-1/2 bg-lime-200/90" />
          <span className="absolute top-1/2 left-1/2 h-px w-2 -translate-x-1/2 -translate-y-1/2 bg-lime-200/90" />
        </div>
      </div>
      <EnemyMarkerLayer />
      <SalvageMarkerLayer />
    </>
  );
}

export function ReticleUpdater() {
  const { camera, size } = useThree();
  const playerApi = usePlayerStoreApi();

  useGameFrame(() => {
    const { aimTargetRef, destroyed } = playerApi.getState();
    const element = reticleElement;
    const aimTarget = aimTargetRef.current;
    if (!element) return;

    if (destroyed || !aimTarget) {
      element.style.display = "none";
      return;
    }

    camera.updateMatrixWorld();
    projectWorldToScreen(
      aimTarget,
      camera,
      size.width,
      size.height,
      screenPosition,
    );

    const margin = 16;
    const onScreen =
      screenPosition.visible &&
      screenPosition.x >= -margin &&
      screenPosition.x <= size.width + margin &&
      screenPosition.y >= -margin &&
      screenPosition.y <= size.height + margin;

    if (!onScreen) {
      element.style.display = "none";
      return;
    }

    element.style.display = "block";
    element.style.left = `${screenPosition.x}px`;
    element.style.top = `${screenPosition.y}px`;
  }, "reticles");

  return null;
}
