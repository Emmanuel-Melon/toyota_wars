"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { usePlayerVitals } from "@/store/player/player-selectors";
import { COMBAT_CONFIG } from "@toyota/combat";
import styles from "./danger-vignette.module.css";

const LOW_HEALTH_THRESHOLD = COMBAT_CONFIG.PLAYER_DANGER_HEALTH_FRACTION;
const HIT_FLASH_MS = 650;
const EDGE_FLASH_FADE_MS = 450;

/**
 * Combat damage screen feedback:
 * 1. Radial red edge hit-flash at ANY HP scaling peak opacity with damage taken
 *    (0.15 for light MG rounds up to 0.45 for heavy cannon/rocket hits).
 * 2. Persistent arterial low-health vignette when hull drops <= 30%.
 */
export function DangerVignette() {
  const { playerHealth, playerMaxHealth, destroyed } = usePlayerVitals();
  const prevHealthRef = useRef(playerHealth);
  const [hitSurge, setHitSurge] = useState(0);
  const edgeFlashRef = useRef<HTMLDivElement | null>(null);
  const edgeFlashState = useRef({ opacity: 0, raf: 0, lastAt: 0 });

  useEffect(() => {
    const prev = prevHealthRef.current;
    prevHealthRef.current = playerHealth;

    if (destroyed || playerMaxHealth <= 0 || playerHealth >= prev) return;

    const damageTaken = prev - playerHealth;
    if (damageTaken <= 0) return;

    // Scale radial red edge flash peak opacity: ~0.15 light MG -> 0.45 heavy cannon/rocket
    const peakOpacity = Math.min(
      0.45,
      Math.max(0.15, 0.12 + (damageTaken / 65) * 0.33),
    );
    const flash = edgeFlashState.current;
    flash.opacity = Math.max(flash.opacity, peakOpacity);
    flash.lastAt = performance.now();
    if (edgeFlashRef.current) {
      edgeFlashRef.current.style.opacity = flash.opacity.toFixed(3);
    }

    if (!flash.raf) {
      const decay = (now: number) => {
        const dt = Math.max(0, now - flash.lastAt);
        flash.lastAt = now;
        flash.opacity = Math.max(0, flash.opacity - (dt / EDGE_FLASH_FADE_MS) * 0.45);
        if (edgeFlashRef.current) {
          edgeFlashRef.current.style.opacity = flash.opacity.toFixed(3);
        }
        if (flash.opacity > 0.002) {
          flash.raf = requestAnimationFrame(decay);
        } else {
          flash.raf = 0;
        }
      };
      flash.raf = requestAnimationFrame(decay);
    }

    if (playerHealth / playerMaxHealth > LOW_HEALTH_THRESHOLD) return;

    const dropRatio = damageTaken / playerMaxHealth;
    if (dropRatio < 0.02) return;

    setHitSurge(1);
    const timer = setTimeout(() => setHitSurge(0), HIT_FLASH_MS);
    return () => clearTimeout(timer);
  }, [destroyed, playerHealth, playerMaxHealth]);

  useEffect(() => {
    const flash = edgeFlashState.current;
    return () => {
      if (flash.raf) {
        cancelAnimationFrame(flash.raf);
        flash.raf = 0;
      }
    };
  }, []);

  if (destroyed || playerMaxHealth <= 0) return null;

  const ratio = Math.max(0, Math.min(1, playerHealth / playerMaxHealth));
  const showCriticalOverlay = ratio <= LOW_HEALTH_THRESHOLD;

  const severity =
    !showCriticalOverlay || LOW_HEALTH_THRESHOLD <= 0
      ? 0
      : Math.min(
          1,
          Math.max(0, (LOW_HEALTH_THRESHOLD - ratio) / LOW_HEALTH_THRESHOLD),
        );

  const pulseBoost = hitSurge > 0 ? Math.min(1, severity + 0.18) : severity;
  const heartbeatSec = (1.5 - severity * 0.72).toFixed(2);
  const style = {
    "--blood-tunnel-inner": (0.1 + pulseBoost * 0.34).toFixed(3),
    "--blood-tunnel-edge": (0.32 + pulseBoost * 0.56).toFixed(3),
    "--blood-rim-opacity": (0.28 + pulseBoost * 0.72).toFixed(3),
    "--blood-splatter-opacity": (0.2 + pulseBoost * 0.8).toFixed(3),
    "--blood-critical-opacity": Math.min(
      1,
      Math.max(0, (pulseBoost - 0.35) * 1.54),
    ).toFixed(3),
    "--blood-pulse-duration": `${heartbeatSec}s`,
  } as CSSProperties;

  return (
    <>
      {/* Damage-scaled radial red edge flash (active on hits at any HP) */}
      <div
        ref={edgeFlashRef}
        aria-hidden="true"
        className={styles.hitEdgeFlash}
        style={{ opacity: 0 }}
      />

      {showCriticalOverlay && (
        <div
          aria-hidden="true"
          className={styles.root}
          data-critical={severity >= 0.5 ? "true" : "false"}
          data-surge={hitSurge > 0 ? "true" : "false"}
          style={style}
        >
      {/* Layer 1: Deep arterial crimson tunnel vignette */}
      <div className={styles.tunnel} />

      {/* Layer 2: Organic fractal-displaced coagulated blood rim & veins */}
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="none"
        className={styles.bloodRim}
      >
        <defs>
          <filter
            id="cod-blood-organic"
            x="-8%"
            y="-8%"
            width="116%"
            height="116%"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.019"
              numOctaves="3"
              seed="11"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="74"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <radialGradient id="cod-blood-frame-grad" cx="50%" cy="50%" r="64%">
            <stop offset="48%" stopColor="#6b0509" stopOpacity="0" />
            <stop offset="70%" stopColor="#8c080e" stopOpacity="0.46" />
            <stop offset="86%" stopColor="#5e0408" stopOpacity="0.86" />
            <stop offset="100%" stopColor="#260103" stopOpacity="0.98" />
          </radialGradient>
        </defs>
        <rect
          x="-60"
          y="-60"
          width="1720"
          height="1020"
          fill="url(#cod-blood-frame-grad)"
          filter="url(#cod-blood-organic)"
        />
      </svg>

      {/* Layer 3: Wet organic blood splatter clusters & satellite droplets on edges */}
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className={styles.splatters}
      >
        <defs>
          <radialGradient id="blood-blot-dark" cx="42%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#b00c14" stopOpacity="0.92" />
            <stop offset="55%" stopColor="#6e050a" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#320204" stopOpacity="0.72" />
          </radialGradient>
          <radialGradient id="blood-blot-bright" cx="35%" cy="35%" r="65%">
            <stop offset="0%" stopColor="#d41922" stopOpacity="0.82" />
            <stop offset="60%" stopColor="#8a0910" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#460306" stopOpacity="0.45" />
          </radialGradient>
        </defs>

        {/* Top-left blood splatter cluster */}
        <g fill="url(#blood-blot-dark)">
          <path d="M-20 -10 C95 -10 175 18 228 66 C262 96 226 128 188 118 C154 109 138 148 112 178 C84 210 38 192 22 232 C8 265 -20 278 -20 278 Z" />
          <circle cx="268" cy="96" r="14" />
          <circle cx="294" cy="118" r="6.5" />
          <circle cx="218" cy="154" r="9.5" />
          <circle cx="152" cy="212" r="11" />
          <circle cx="96" cy="252" r="6" />
          <ellipse cx="322" cy="64" rx="18" ry="8" transform="rotate(-18 322 64)" />
        </g>

        {/* Top-right blood splatter cluster */}
        <g fill="url(#blood-blot-dark)">
          <path d="M1620 -10 C1500 -10 1408 26 1352 78 C1314 114 1354 146 1396 134 C1432 124 1456 168 1486 202 C1516 236 1558 214 1574 268 C1592 316 1620 320 1620 320 Z" />
          <circle cx="1312" cy="108" r="15" />
          <circle cx="1276" cy="134" r="7" />
          <circle cx="1364" cy="176" r="10" />
          <circle cx="1434" cy="236" r="12" />
          <circle cx="1498" cy="284" r="6.5" />
          <ellipse cx="1245" cy="72" rx="22" ry="7.5" transform="rotate(14 1245 72)" />
        </g>

        {/* Bottom-left heavy splatter & drip streak */}
        <g fill="url(#blood-blot-dark)">
          <path d="M-20 910 C115 910 218 872 282 818 C320 786 276 742 230 756 C188 768 168 712 128 672 C92 636 42 664 16 610 C-6 565 -20 560 -20 560 Z" />
          <circle cx="316" cy="788" r="17" />
          <circle cx="352" cy="762" r="7.5" />
          <circle cx="242" cy="712" r="11" />
          <circle cx="164" cy="634" r="13" />
          <circle cx="112" cy="576" r="6.5" />
          <ellipse cx="388" cy="838" rx="26" ry="9" transform="rotate(12 388 838)" />
        </g>

        {/* Bottom-right heavy splatter & droplets */}
        <g fill="url(#blood-blot-dark)">
          <path d="M1620 910 C1485 910 1378 866 1316 808 C1274 770 1322 728 1368 746 C1408 760 1432 706 1474 666 C1512 630 1556 658 1582 602 C1602 558 1620 548 1620 548 Z" />
          <circle cx="1276" cy="778" r="16" />
          <circle cx="1240" cy="748" r="7" />
          <circle cx="1352" cy="702" r="10.5" />
          <circle cx="1436" cy="624" r="12.5" />
          <circle cx="1496" cy="568" r="6" />
          <ellipse cx="1205" cy="836" rx="24" ry="8.5" transform="rotate(-14 1205 836)" />
        </g>

        {/* Secondary bright crimson spatter spray (intensifies at critical HP) */}
        <g className={styles.criticalSplatters} fill="url(#blood-blot-bright)">
          <circle cx="420" cy="88" r="11" />
          <circle cx="456" cy="66" r="5" />
          <circle cx="1152" cy="94" r="12" />
          <circle cx="1114" cy="74" r="5.5" />
          <circle cx="88" cy="396" r="14" />
          <circle cx="132" cy="432" r="7" />
          <circle cx="1508" cy="414" r="15" />
          <circle cx="1464" cy="452" r="7.5" />
          <circle cx="486" cy="818" r="13" />
          <circle cx="534" cy="842" r="6" />
          <circle cx="1102" cy="812" r="12" />
          <circle cx="1056" cy="844" r="5.5" />
          <ellipse cx="640" cy="34" rx="52" ry="14" transform="rotate(-4 640 34)" />
          <ellipse cx="980" cy="868" rx="58" ry="15" transform="rotate(3 980 868)" />
        </g>
      </svg>
        </div>
      )}
    </>
  );
}
