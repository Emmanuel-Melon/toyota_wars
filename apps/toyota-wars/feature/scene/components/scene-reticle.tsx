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
import { SalvageMarkerLayer } from "../../combat/components/wreck-markers";
import styles from "./scene-reticle.module.css";

const RETICLE_DOM_ID = "scene-reticle-root";
let reticleElement: HTMLDivElement | null = null;
const screenPosition: ScreenPosition = { x: 0, y: 0, visible: false };

export function getReticleScreenPosition(): Readonly<ScreenPosition> {
  return screenPosition;
}

function VehicleReticleSvg() {
  return (
    <svg viewBox="0 0 96 96" className={styles.svg} aria-hidden="true">
      {/* Outer AA deflection ring (4 segmented tactical arcs) */}
      <g className={styles.outerRing}>
        <circle
          cx="48"
          cy="48"
          r="34"
          strokeDasharray="30 23.4"
          strokeDashoffset="15"
          className={styles.ringArc}
        />
        {/* Fine outer cardinal ticks */}
        <path
          d="M48 7 V13 M48 83 V89 M7 48 H13 M83 48 H89"
          className={styles.cardinalTicks}
        />
      </g>

      {/* Horizontal lead stadia & ballistic drop marks */}
      <g className={styles.stadia}>
        {/* Left lead bar + mil pips */}
        <path d="M18 48 H35 M24 45.5 V50.5 M30 46.5 V49.5" />
        {/* Right lead bar + mil pips */}
        <path d="M61 48 H78 M72 45.5 V50.5 M66 46.5 V49.5" />
        {/* Top vertical reference */}
        <path d="M48 22 V35" />
        {/* Bottom ballistic drop stadia */}
        <path d="M48 61 V75 M44.5 65 H51.5 M45.5 70 H50.5 M46.5 75 H49.5" />
      </g>

      {/* Inner lock-on brackets (snap inward when tracking target) */}
      <g className={styles.lockBrackets}>
        <path d="M36 41 V36 H41" />
        <path d="M60 41 V36 H55" />
        <path d="M36 55 V60 H41" />
        <path d="M60 55 V60 H55" />
      </g>

      {/* Precision center pip */}
      <circle cx="48" cy="48" r="1.75" className={styles.centerDot} />
    </svg>
  );
}

export function SceneReticle({
  containerRef,
}: {
  containerRef: RefObject<HTMLElement | null>;
}) {
  const { aimRef } = usePlayerFrameRefs();
  const { aimMode } = usePlayerAim();
  const reticleRef = useRef<HTMLDivElement>(null);
  useAimControls(aimRef, containerRef);

  const isAuto = aimMode === "auto";

  return (
    <>
      <div
        id={RETICLE_DOM_ID}
        ref={(element) => {
          reticleRef.current = element;
          reticleElement = element;
        }}
        data-locked={isAuto ? "true" : "false"}
        className={styles.root}
        aria-hidden="true"
      >
        <div className={styles.anchor}>
          <VehicleReticleSvg />
          <span className={styles.lockTag}>TRK</span>
        </div>
      </div>
      <SalvageMarkerLayer />
    </>
  );
}

export function ReticleUpdater() {
  const { camera, size } = useThree();
  const playerApi = usePlayerStoreApi();

  useGameFrame(() => {
    const { aimTargetRef, aimMode, playerAimController, destroyed } =
      playerApi.getState();

    // Fall back to DOM lookup so R3F/DOM Fast Refresh never desyncs the ref
    const element =
      reticleElement && reticleElement.isConnected
        ? reticleElement
        : (document.getElementById(RETICLE_DOM_ID) as HTMLDivElement | null);
    if (!element) return;
    reticleElement = element;

    const aimTarget = aimTargetRef.current;
    if (destroyed || !aimTarget) {
      screenPosition.visible = false;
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

    const margin = 24;
    const onScreen =
      screenPosition.visible &&
      screenPosition.x >= -margin &&
      screenPosition.x <= size.width + margin &&
      screenPosition.y >= -margin &&
      screenPosition.y <= size.height + margin;

    if (!onScreen) {
      screenPosition.visible = false;
      element.style.display = "none";
      return;
    }

    const hasTargetLock =
      aimMode === "auto" || playerAimController.current.getTargetId() !== null;
    const nextLocked = hasTargetLock ? "true" : "false";
    if (element.dataset.locked !== nextLocked) {
      element.dataset.locked = nextLocked;
    }

    element.style.display = "block";
    element.style.left = "0px";
    element.style.top = "0px";
    element.style.transform = `translate3d(${screenPosition.x}px, ${screenPosition.y}px, 0)`;
  }, "reticles");

  return null;
}
