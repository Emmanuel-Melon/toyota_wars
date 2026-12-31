"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { isCombatActive } from "@toyota/combat";
import { usePlayerVitals } from "@/store/player/player-selectors";
import {
  subscribePickupFeedback,
  type PickupFeedbackEvent,
} from "@/lib/salvage/pickup-feedback";
import { useHudPeek } from "@/lib/hud/hud-peek";
import { HullHealthIcon } from "@/components/HullHealthIcon";
import layout from "@/feature/hud/components/hud-layout.module.css";
import { cn } from "@/lib/utils";

const IDLE_FADE_DELAY_MS = 4500;
const DAMAGE_LAG_DELAY_MS = 400;
const ALWAYS_VISIBLE_THRESHOLD = 80;
const CRITICAL_THRESHOLD = 35;

export function PlayerHealthBar({ compact = false }: { compact?: boolean }) {
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const peeking = useHudPeek();

  const percent = Math.max(
    0,
    Math.min(100, (playerHealth / Math.max(1, playerMaxHealth)) * 100),
  );

  const [flash, setFlash] = useState(false);
  const [deltas, setDeltas] = useState<readonly PickupFeedbackEvent[]>([]);
  const [ghostPercent, setGhostPercent] = useState(percent);
  const [recentActivity, setRecentActivity] = useState(true);

  const prevPercentRef = useRef(percent);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lagTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bumpActivity = () => {
    setRecentActivity(true);
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    fadeTimer.current = setTimeout(() => {
      if (isCombatActive(IDLE_FADE_DELAY_MS)) {
        // Re-check once combat window cools down
        bumpActivity();
        return;
      }
      setRecentActivity(false);
    }, IDLE_FADE_DELAY_MS);
  };

  // Kick off initial idle fade timer on mount
  useEffect(() => {
    bumpActivity();
    return () => {
      if (fadeTimer.current) clearTimeout(fadeTimer.current);
      if (lagTimer.current) clearTimeout(lagTimer.current);
      if (flashTimer.current) clearTimeout(flashTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track damage (400ms ghost-bar lag) & repairs (instant snap + reveal)
  useEffect(() => {
    const prev = prevPercentRef.current;
    prevPercentRef.current = percent;

    if (Math.abs(percent - prev) < 0.05) return;

    bumpActivity();

    if (percent < prev) {
      if (lagTimer.current) clearTimeout(lagTimer.current);
      lagTimer.current = setTimeout(() => {
        setGhostPercent(percent);
      }, DAMAGE_LAG_DELAY_MS);
    } else {
      if (lagTimer.current) clearTimeout(lagTimer.current);
      setGhostPercent(percent);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [percent]);

  // Periodically wake the bar if combat becomes active while at full health
  useEffect(() => {
    const interval = setInterval(() => {
      if (isCombatActive(IDLE_FADE_DELAY_MS)) {
        bumpActivity();
      }
    }, 1000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const unsub = subscribePickupFeedback((event) => {
      if (event.type !== "repair") return;
      bumpActivity();
      setFlash(true);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlash(false), 180);

      setDeltas((prev) => [...prev.slice(-2), event]);
      const clearTimer = setTimeout(() => {
        setDeltas((prev) => prev.filter((item) => item.id !== event.id));
      }, 780);
      timers.push(clearTimer);
    });
    return () => {
      unsub();
      for (const t of timers) clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isCritical = percent <= CRITICAL_THRESHOLD;
  const isDamaged = percent < ALWAYS_VISIBLE_THRESHOLD;
  const fullyVisible = peeking || recentActivity || isDamaged || flash;

  return (
    <div
      className={cn(
        "pointer-events-none select-none transition-opacity duration-500 ease-out",
        compact ? layout.mobileHealth : layout.desktopHealth,
        fullyVisible ? "opacity-100" : "opacity-[0.22]",
      )}
      aria-label="Player health"
    >
      <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2">
        <AnimatePresence>
          {deltas.map((delta) => (
            <motion.span
              key={delta.id}
              initial={{ opacity: 0.95, y: 0 }}
              animate={{ opacity: 0, y: -14 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.75, ease: "easeOut" }}
              className="block font-mono text-[11px] font-semibold tracking-wide whitespace-nowrap text-[#f0a846] drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]"
            >
              {delta.label}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      {/* Dark-glass tactical plate matching ActionPromptCard */}
      <div
        className={cn(
          "relative flex items-center gap-2.5 rounded-[2px] border-y px-3.5 py-2 backdrop-blur-[4px] transition-colors duration-150",
          "bg-[linear-gradient(90deg,rgba(24,30,21,0)_0%,rgba(28,34,24,0.86)_12%,rgba(28,34,24,0.88)_88%,rgba(24,30,21,0)_100%)]",
          flash
            ? "border-[#f0a846]/80 shadow-[0_0_18px_rgba(240,168,70,0.35)]"
            : isCritical
              ? "border-[#dc4a3a]/65 shadow-[0_0_14px_rgba(220,74,58,0.28)]"
              : "border-[rgb(176_164_126/0.34)] shadow-[0_6px_18px_rgba(0,0,0,0.45)]",
        )}
      >
        <HullHealthIcon
          className={cn(
            "shrink-0 drop-shadow-[0_1px_4px_rgba(0,0,0,0.7)] transition-colors duration-150",
            flash
              ? "text-[#f0a846]"
              : isCritical
                ? "text-[#e05242]"
                : "text-[#ebe6d8]/90",
            compact ? "h-4 w-4" : "h-5 w-5",
          )}
        />
        <span
          className="h-4 w-[1px] shrink-0 bg-[linear-gradient(180deg,transparent_0%,rgba(218,208,178,0.3)_20%,rgba(218,208,178,0.3)_80%,transparent_100%)]"
          aria-hidden="true"
        />

        <div
          role="progressbar"
          aria-label="Hull"
          aria-valuemin={0}
          aria-valuemax={playerMaxHealth}
          aria-valuenow={Math.ceil(playerHealth)}
          className="relative h-[6px] flex-1 overflow-hidden rounded-[2px] bg-black/65 ring-1 ring-white/10"
        >
          {/* Damage-lag ghost bar (drains 400ms after hit) */}
          <div
            className="absolute inset-y-0 left-0 rounded-[inherit] bg-[#f7dfb0] transition-[width] duration-300 ease-out"
            style={{ width: `${Math.max(percent, ghostPercent)}%` }}
          />
          {/* Live hull fill */}
          <div
            className={cn(
              "relative h-full rounded-[inherit] transition-[width] duration-100 ease-out",
              flash
                ? "bg-[#f0a846] shadow-[0_0_12px_rgba(240,168,70,0.65)]"
                : isCritical
                  ? "bg-[#dc4a3a] shadow-[0_0_10px_rgba(220,74,58,0.55)]"
                  : "bg-gradient-to-r from-[#d6cbb3] to-[#f3eee1]",
            )}
            style={{ width: `${percent}%` }}
          />
        </div>

        <span
          className={cn(
            "w-8 text-right font-mono text-[10px] font-semibold tabular-nums tracking-wider",
            flash
              ? "text-[#f0a846]"
              : isCritical
                ? "text-[#e56b5d]"
                : "text-[#ebe6d8]/80",
          )}
        >
          {Math.ceil(percent)}%
        </span>
      </div>
    </div>
  );
}
