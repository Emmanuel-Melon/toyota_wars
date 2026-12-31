"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  usePlayerIdentity,
  usePlayerWeaponStatus,
} from "@/store/player/player-selectors";
import { useCombatAmmo } from "@/store/combat/combat-selectors";
import {
  subscribePickupFeedback,
  type PickupFeedbackEvent,
} from "@/lib/salvage/pickup-feedback";
import { Zu23Icon } from "@/components/Zu23Icon";
import { AmmoCounter } from "@/feature/combat/components/ammo-counter";
import layout from "@/feature/hud/components/hud-layout.module.css";
import { cn } from "@/lib/utils";

export function VehicleStatusPanel({ compact = false }: { compact?: boolean }) {
  const { currentAmmo, reserveAmmo, maxAmmo } = useCombatAmmo();
  const { playerWeapon } = usePlayerIdentity();
  const weaponStatus = usePlayerWeaponStatus();
  const [flash, setFlash] = useState(false);
  const [deltas, setDeltas] = useState<readonly PickupFeedbackEvent[]>([]);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    const unsub = subscribePickupFeedback((event) => {
      if (event.type !== "ammo") return;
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
      if (flashTimer.current) clearTimeout(flashTimer.current);
      for (const t of timers) clearTimeout(t);
    };
  }, []);

  const isCritical =
    weaponStatus.overheated ||
    currentAmmo <= 0 ||
    currentAmmo / Math.max(1, maxAmmo) <= 0.25;

  return (
    <div
      className={cn(
        "pointer-events-none select-none",
        compact ? layout.mobileVehiclePanel : layout.desktopVehiclePanel,
      )}
      aria-label="Vehicle status"
    >
      <div className="pointer-events-none absolute -top-6 right-2">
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
          "relative rounded-[2px] border-y border-r-2 backdrop-blur-[4px] transition-colors duration-150",
          "bg-[linear-gradient(270deg,rgba(26,32,22,0.88)_0%,rgba(28,34,24,0.74)_76%,rgba(28,34,24,0)_100%)]",
          compact ? "px-2.5 py-2" : "py-2.5 pr-3.5 pl-4",
          flash
            ? "border-y-[#f0a846]/70 border-r-[#f0a846] shadow-[0_0_18px_rgba(240,168,70,0.35)]"
            : isCritical
              ? "border-y-[#dc4a3a]/45 border-r-[#dc4a3a]/85 shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
              : "border-y-[rgb(176_164_126/0.32)] border-r-[#f0a846]/75 shadow-[0_6px_18px_rgba(0,0,0,0.42)]",
        )}
      >
        <AmmoCounter
          current={currentAmmo}
          capacity={maxAmmo}
          reserve={reserveAmmo}
          heat={weaponStatus.heat}
          reloading={weaponStatus.reloading}
          overheated={weaponStatus.overheated}
          reloadRemaining={weaponStatus.reloadRemaining}
          label={playerWeapon.label}
          icon={
            <Zu23Icon
              className={cn(
                "h-10 w-14 transition-colors duration-150",
                flash && "text-[#f0a846]",
              )}
            />
          }
          compact={compact}
        />
      </div>
    </div>
  );
}
