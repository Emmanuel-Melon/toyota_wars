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
import { AmmoCounter } from "@/feature/combat/components/ammo-counter";
import layout from "@/feature/hud/components/hud-layout.module.css";
import { HudPanel } from "@/feature/hud/components/hud-parts";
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

  return (
    <HudPanel
      className={cn(
        "pointer-events-none transition-colors duration-150",
        compact ? layout.mobileVehiclePanel : layout.desktopVehiclePanel,
        flash && "!border-[#f0a846] shadow-[0_0_16px_rgba(240,168,70,0.45)]",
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
      <AmmoCounter
        current={currentAmmo}
        capacity={maxAmmo}
        reserve={reserveAmmo}
        heat={weaponStatus.heat}
        reloading={weaponStatus.reloading}
        overheated={weaponStatus.overheated}
        reloadRemaining={weaponStatus.reloadRemaining}
        label={playerWeapon.label}
        compact={compact}
      />
    </HudPanel>
  );
}
