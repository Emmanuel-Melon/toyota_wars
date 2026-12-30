"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { usePlayerVitals } from "@/store/player/player-selectors";
import {
  subscribePickupFeedback,
  type PickupFeedbackEvent,
} from "@/lib/salvage/pickup-feedback";
import layout from "@/feature/hud/components/hud-layout.module.css";
import { HudPanel } from "@/feature/hud/components/hud-parts";
import { cn } from "@/lib/utils";

export function PlayerHealthBar({ compact = false }: { compact?: boolean }) {
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const [flash, setFlash] = useState(false);
  const [deltas, setDeltas] = useState<readonly PickupFeedbackEvent[]>([]);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const unsub = subscribePickupFeedback((event) => {
      if (event.type !== "repair") return;
      setFlash(true);
      if (flashTimer.current) clearTimeout(flashTimer.current);
      flashTimer.current = setTimeout(() => setFlash(false), 150);

      setDeltas((prev) => [...prev.slice(-2), event]);
      const clearTimer = setTimeout(() => {
        setDeltas((prev) => prev.filter((item) => item.id !== event.id));
      }, 780);
      timers.push(clearTimer);
    });
    return () => {
      unsub();
      if (flashTimer.current) clearTimeout(flashTimer.current);
      for (const t of timers) clearTimeout(t);
    };
  }, []);

  const percent = Math.max(
    0,
    Math.min(100, (playerHealth / playerMaxHealth) * 100),
  );

  return (
    <HudPanel
      className={cn(
        "pointer-events-none transition-colors duration-150",
        compact ? layout.mobileHealth : layout.desktopHealth,
        flash && "!border-[#f0a846] shadow-[0_0_16px_rgba(240,168,70,0.45)]",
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
      <div className="flex items-center gap-2">
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className={cn(
            "shrink-0 transition-colors duration-150",
            flash ? "text-[#f0a846]" : "text-gold",
            compact ? "h-3.5 w-3.5" : "h-4 w-4",
          )}
          aria-hidden="true"
        >
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </svg>
        <div
          role="progressbar"
          aria-label="Hull"
          aria-valuemin={0}
          aria-valuemax={playerMaxHealth}
          aria-valuenow={Math.ceil(playerHealth)}
          className="h-1.5 flex-1 overflow-hidden rounded-[3px] bg-white/20"
        >
          <div
            className={cn(
              "h-full rounded-[inherit] transition-[width] duration-100 ease-out",
              flash
                ? "bg-[#f0a846] shadow-[0_0_12px_rgba(240,168,70,0.65)]"
                : "bg-gradient-to-r from-[#c0392b] to-gold shadow-[0_0_10px_rgba(255,210,122,0.35)]",
            )}
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </HudPanel>
  );
}
