"use client";

import { useEffect, useRef } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGameFrame } from "@/render-loop";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { getReticleScreenPosition } from "@/feature/scene/components/scene-reticle";
import { cn } from "@/lib/utils";
import styles from "./recon-mark-tracker.module.css";

const TRACKER_DOM_ID = "recon-mark-tracker-root";
const ARRIVAL_RADIUS_METERS = 12;

// World-space vertical lift (floats waypoint above horizon & silhouettes)
const Y_OFFSET_SCALE = 0.03;
const Y_OFFSET_MIN = 4;
const Y_OFFSET_MAX = 35;

// Crosshair proximity fade & label collapse thresholds (px)
const INNER_RADIUS_PX = 45;
const OUTER_RADIUS_PX = 130;
const MIN_OPACITY = 0.15;

// Viewport edge clamp padding for forward-hemisphere targets
const EDGE_MARGIN_X = 48;
const EDGE_MARGIN_TOP = 72;
const EDGE_MARGIN_BOTTOM = 96;

interface TrackerDomHandles {
  root: HTMLDivElement | null;
  rotor: SVGGElement | null;
  arrivedIcon: SVGGElement | null;
  chevronIcon: SVGGElement | null;
  compassSvg: SVGSVGElement | null;
  kicker: HTMLSpanElement | null;
  countBadge: HTMLSpanElement | null;
  distanceValue: HTMLSpanElement | null;
  distanceUnit: HTMLSpanElement | null;
}

const domHandles: TrackerDomHandles = {
  root: null,
  rotor: null,
  arrivedIcon: null,
  chevronIcon: null,
  compassSvg: null,
  kicker: null,
  countBadge: null,
  distanceValue: null,
  distanceUnit: null,
};

let trackerHidden = false;

const targetWorldPos = new THREE.Vector3();
const markerWorldPos = new THREE.Vector3();

function shortestAngleDeltaDeg(currentDeg: number, targetDeg: number): number {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

/**
 * DOM overlay node for the projected 3D recon mark waypoint.
 * Positioned and faded imperatively each frame by `ReconMarkTrackerUpdater`
 * inside the R3F canvas with zero React re-renders.
 */
export function ReconMarkTracker({
  hidden = false,
  className,
}: {
  hidden?: boolean;
  className?: string;
}) {
  useEffect(() => {
    trackerHidden = hidden;
    if (hidden && domHandles.root) {
      domHandles.root.style.display = "none";
    }
    return () => {
      trackerHidden = true;
      if (domHandles.root) {
        domHandles.root.style.display = "none";
      }
    };
  }, [hidden]);

  return (
    <div
      id={TRACKER_DOM_ID}
      ref={(el) => {
        domHandles.root = el;
      }}
      className={cn(styles.wrap, className)}
      data-near-crosshair="false"
      data-arrived="false"
      aria-live="polite"
    >
      <div className={styles.anchor}>
        <div className={styles.compassSlot}>
          <svg
            ref={(el) => {
              domHandles.compassSvg = el;
            }}
            viewBox="0 0 44 44"
            className={styles.compassSvg}
            aria-hidden="true"
          >
            {/* Outer ring track & segmented tactical arc */}
            <circle cx="22" cy="22" r="18" className={styles.ringTrack} />
            <circle
              cx="22"
              cy="22"
              r="18"
              strokeDasharray="24 8 24 8 24 25"
              transform="rotate(-90 22 22)"
              className={styles.ringArc}
            />

            {/* Cardinal compass ticks */}
            <path
              d="M22 2.5V5.5 M22 38.5V41.5 M2.5 22H5.5 M38.5 22H41.5"
              className={styles.ticks}
            />

            {/* Arrived lock-on diamond */}
            <g
              ref={(el) => {
                domHandles.arrivedIcon = el;
              }}
              className={styles.arrivedReticle}
              style={{ display: "none" }}
            >
              <path d="M22 12.5 L31.5 22 L22 31.5 L12.5 22 Z" />
              <circle cx="22" cy="22" r="2.2" fill="currentColor" stroke="none" />
            </g>

            {/* Rotating directional chevron */}
            <g
              ref={(el) => {
                domHandles.chevronIcon = el;
              }}
            >
              <g
                ref={(el) => {
                  domHandles.rotor = el;
                }}
                className={styles.rotor}
              >
                <path
                  d="M22 8.5 L28.5 25.5 L22 21.8 L15.5 25.5 Z"
                  fill="currentColor"
                />
                <circle
                  cx="22"
                  cy="30.5"
                  r="1.4"
                  fill="currentColor"
                  opacity="0.55"
                />
              </g>
            </g>
          </svg>
        </div>

        <div className={styles.labelGroup}>
          <span className={styles.divider} aria-hidden="true" />
          <div className={styles.telemetry}>
            <div className={styles.kickerRow}>
              <span
                ref={(el) => {
                  domHandles.kicker = el;
                }}
                className={styles.kicker}
              >
                RECON MARK
              </span>
              <span
                ref={(el) => {
                  domHandles.countBadge = el;
                }}
                className={styles.countBadge}
                style={{ display: "none" }}
              />
            </div>

            <div className={styles.distanceRow}>
              <span
                ref={(el) => {
                  domHandles.distanceValue = el;
                }}
                className={styles.distanceValue}
              >
                0
              </span>
              <span
                ref={(el) => {
                  domHandles.distanceUnit = el;
                }}
                className={styles.distanceUnit}
              >
                M
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * R3F-side projector for `ReconMarkTracker`:
 * 1. Lifts target world Y by `clamp(dist * 0.03, 4, 35)` above the horizon.
 * 2. Projects into screen space and hides targets behind the camera (`z > 1`).
 * 3. Fades opacity (`0.15` -> `1.0`) between 45px and 130px from the crosshair
 *    and collapses the text label inside 130px so the center reticle stays clear.
 */
export function ReconMarkTrackerUpdater() {
  const { camera, size } = useThree();
  const arena = useArenaRuntime();
  const combatApi = useCombatStoreApi();
  const playerApi = usePlayerStoreApi();
  const smoothAngleRef = useRef<number | null>(null);
  const lastTextRef = useRef({
    distanceValue: "",
    distanceUnit: "",
    arrived: false,
    markCount: -1,
  });

  useGameFrame((_, delta) => {
    const root =
      domHandles.root && domHandles.root.isConnected
        ? domHandles.root
        : (document.getElementById(TRACKER_DOM_ID) as HTMLDivElement | null);
    if (!root) return;
    domHandles.root = root;

    const { reconMarks } = combatApi.getState();
    const { playerBody, destroyed } = playerApi.getState();
    const primaryTarget = reconMarks[0];

    if (trackerHidden || destroyed || !primaryTarget) {
      smoothAngleRef.current = null;
      if (root.style.display !== "none") root.style.display = "none";
      return;
    }

    // 1. Sample target world position (never mutating entity coordinates) and lift Y
    const groundY = arena.terrain.getHeight(primaryTarget.x, primaryTarget.z);
    targetWorldPos.set(primaryTarget.x, groundY, primaryTarget.z);

    const camDist = camera.position.distanceTo(targetWorldPos);
    const yOffset = THREE.MathUtils.clamp(
      camDist * Y_OFFSET_SCALE,
      Y_OFFSET_MIN,
      Y_OFFSET_MAX,
    );
    markerWorldPos.copy(targetWorldPos);
    markerWorldPos.y += yOffset;

    // 2. Project to NDC and skip/hide if behind the camera (minimap handles rear marks)
    camera.updateMatrixWorld();
    markerWorldPos.project(camera);

    if (markerWorldPos.z > 1) {
      if (root.style.display !== "none") root.style.display = "none";
      return;
    }

    const rawX = (markerWorldPos.x * 0.5 + 0.5) * size.width;
    const rawY = (-markerWorldPos.y * 0.5 + 0.5) * size.height;

    const maxX = Math.max(EDGE_MARGIN_X, size.width - EDGE_MARGIN_X);
    const maxY = Math.max(EDGE_MARGIN_TOP, size.height - EDGE_MARGIN_BOTTOM);
    const screenX = THREE.MathUtils.clamp(rawX, EDGE_MARGIN_X, maxX);
    const screenY = THREE.MathUtils.clamp(rawY, EDGE_MARGIN_TOP, maxY);

    // 3. Distance to screen center AND live crosshair reticle (take tighter distance)
    const centerX = size.width * 0.5;
    const centerY = size.height * 0.5;
    let distToCrosshair = Math.hypot(screenX - centerX, screenY - centerY);

    const reticlePos = getReticleScreenPosition();
    if (reticlePos.visible) {
      const distToReticle = Math.hypot(
        screenX - reticlePos.x,
        screenY - reticlePos.y,
      );
      if (distToReticle < distToCrosshair) {
        distToCrosshair = distToReticle;
      }
    }

    const fadeT = THREE.MathUtils.clamp(
      (distToCrosshair - INNER_RADIUS_PX) /
        (OUTER_RADIUS_PX - INNER_RADIUS_PX),
      0,
      1,
    );
    const opacity = THREE.MathUtils.lerp(MIN_OPACITY, 1.0, fadeT);
    const nearCrosshair = distToCrosshair < OUTER_RADIUS_PX ? "true" : "false";

    // 4. Update distance readout & rotating directional chevron
    const dx = primaryTarget.x - playerBody.position.x;
    const dz = primaryTarget.z - playerBody.position.z;
    const distance = Math.hypot(dx, dz);
    const meters = Math.round(distance);
    const isKm = meters >= 1000;
    const distanceValue = isKm ? (meters / 1000).toFixed(1) : `${meters}`;
    const distanceUnit = isKm ? "KM" : "M";
    const arrived = distance <= ARRIVAL_RADIUS_METERS;
    const markCount = reconMarks.length;

    const bearing = Math.atan2(dx, dz);
    const relRad = bearing - playerBody.heading;
    const targetAngleDeg = (relRad * 180) / Math.PI;
    if (smoothAngleRef.current === null) {
      smoothAngleRef.current = targetAngleDeg;
    } else {
      const deltaDeg = shortestAngleDeltaDeg(
        smoothAngleRef.current,
        targetAngleDeg,
      );
      const turnAlpha = 1 - Math.exp(-18 * Math.min(delta, 0.05));
      smoothAngleRef.current += deltaDeg * turnAlpha;
    }

    if (domHandles.rotor) {
      domHandles.rotor.style.transform = `rotate(${smoothAngleRef.current.toFixed(2)}deg)`;
    }

    const prev = lastTextRef.current;
    if (prev.distanceValue !== distanceValue) {
      prev.distanceValue = distanceValue;
      if (domHandles.distanceValue) {
        domHandles.distanceValue.textContent = distanceValue;
      }
    }
    if (prev.distanceUnit !== distanceUnit) {
      prev.distanceUnit = distanceUnit;
      if (domHandles.distanceUnit) {
        domHandles.distanceUnit.textContent = distanceUnit;
      }
    }
    if (prev.arrived !== arrived) {
      prev.arrived = arrived;
      root.dataset.arrived = arrived ? "true" : "false";
      if (domHandles.kicker) {
        domHandles.kicker.textContent = arrived ? "ON TARGET" : "RECON MARK";
      }
      if (domHandles.arrivedIcon) {
        domHandles.arrivedIcon.style.display = arrived ? "" : "none";
      }
      if (domHandles.chevronIcon) {
        domHandles.chevronIcon.style.display = arrived ? "none" : "";
      }
    }
    if (prev.markCount !== markCount) {
      prev.markCount = markCount;
      if (domHandles.countBadge) {
        if (markCount > 1) {
          domHandles.countBadge.textContent = `+${markCount - 1}`;
          domHandles.countBadge.style.display = "";
        } else {
          domHandles.countBadge.style.display = "none";
        }
      }
    }

    if (root.dataset.nearCrosshair !== nearCrosshair) {
      root.dataset.nearCrosshair = nearCrosshair;
    }
    root.style.display = "block";
    root.style.opacity = opacity.toFixed(3);
    root.style.transform = `translate3d(${screenX.toFixed(1)}px, ${screenY.toFixed(1)}px, 0)`;
  }, "reticles");

  return null;
}