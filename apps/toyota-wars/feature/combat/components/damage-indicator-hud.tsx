"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { getSnapshot, playerHeadingRef, subscribe } from "@toyota/combat";
import styles from "./damage-indicator-hud.module.css";

const HIT_INTENSITY_THRESHOLD = 0.88;
const PUNCH_MS = 95;

function ThreatCrescentSvg() {
  return (
    <svg viewBox="0 0 120 44" className={styles.arcSvg} aria-hidden="true">
      {/* Tapered curved crescent wedge hugging the reticle ring */}
      <path
        d="M12 31 Q60 6 108 31 Q60 19 12 31 Z"
        className={styles.crescentFill}
      />
      {/* Crisp luminous inner leading edge */}
      <path d="M26 24.5 Q60 11 94 24.5" className={styles.coreHighlight} />
      {/* Directional apex chevron notch pointing squarely at the threat */}
      <path d="M60 4 L66.5 13 L60 10.2 L53.5 13 Z" className={styles.chevronTip} />
    </svg>
  );
}

/**
 * AAA curved directional incoming-fire & hit-confirm HUD ring.
 * Rendered outside <Canvas> in the DOM HUD; updates at 60fps via direct
 * `style.transform` / `style.opacity` writes with zero per-frame React renders.
 */
export function DamageIndicatorHud() {
  const warnings = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
  const elRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const heading = playerHeadingRef.current;
      const now = performance.now();
      const minDim = Math.min(window.innerWidth, window.innerHeight);
      const radius = Math.max(118, Math.min(186, minDim * 0.19));

      for (const w of getSnapshot()) {
        const el = elRefs.current.get(w.id);
        if (!el) continue;

        const age = Math.max(0, now - w.createdAt);
        const progress = Math.min(1, age / Math.max(1, w.durationMs));
        const fade = Math.pow(Math.max(0, 1 - progress), 1.4);

        // Quick tactile outward punch on impact/shot detection
        const punch = age < PUNCH_MS ? 1 + (1 - age / PUNCH_MS) * 0.16 : 1;
        const hitBoost = w.intensity >= HIT_INTENSITY_THRESHOLD ? 1.08 : 1;
        const r = radius + (punch - 1) * 34;

        // screenAngle: 0 = up, +π/2 = right.
        const screenAngle = w.worldAngle - heading;
        const x = Math.sin(screenAngle) * r;
        const y = -Math.cos(screenAngle) * r;
        const deg = (screenAngle * 180) / Math.PI;
        const scale = punch * hitBoost;

        const isHit = w.intensity >= HIT_INTENSITY_THRESHOLD;
        const peakOpacity = isHit ? 0.9 : Math.min(0.76, 0.22 + w.intensity * 0.65);

        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${deg.toFixed(2)}deg) scale(${scale.toFixed(3)})`;
        el.style.opacity = (fade * peakOpacity).toFixed(3);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className={styles.overlay} aria-hidden="true">
      {/* Shared SVG gradient definitions for warning & direct-hit crescents */}
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <linearGradient id="threat-arc-grad-warn" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ff5a26" stopOpacity="0" />
            <stop offset="22%" stopColor="#ff5a26" stopOpacity="0.88" />
            <stop offset="50%" stopColor="#ff8838" stopOpacity="1" />
            <stop offset="78%" stopColor="#ff5a26" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#ff5a26" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="threat-arc-grad-hit" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#b80912" stopOpacity="0" />
            <stop offset="18%" stopColor="#e01018" stopOpacity="0.94" />
            <stop offset="50%" stopColor="#ff3b2f" stopOpacity="1" />
            <stop offset="82%" stopColor="#e01018" stopOpacity="0.94" />
            <stop offset="100%" stopColor="#b80912" stopOpacity="0" />
          </linearGradient>
        </defs>
      </svg>

      <div className={styles.origin}>
        {warnings.map((w) => (
          <div
            key={w.id}
            ref={(el) => {
              if (el) elRefs.current.set(w.id, el);
              else elRefs.current.delete(w.id);
            }}
            className={styles.indicator}
            data-hit={w.intensity >= HIT_INTENSITY_THRESHOLD ? "true" : "false"}
          >
            <ThreatCrescentSvg />
          </div>
        ))}
      </div>
    </div>
  );
}
