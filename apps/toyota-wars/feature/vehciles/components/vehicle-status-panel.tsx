"use client";

import {
  usePlayerIdentity,
  usePlayerWeaponStatus,
} from "@/store/player/player-selectors";
import { useCombatHud } from "@/store/combat/combat-selectors";
import { AmmoCounter } from "@/feature/combat/components/ammo-counter";
import layout from "@/feature/hud/components/hud-layout.module.css";
import { HudPanel } from "@/feature/hud/components/hud-parts";

export function VehicleStatusPanel({ compact = false }: { compact?: boolean }) {
  const { stats, maxAmmo } = useCombatHud();
  const { playerWeapon } = usePlayerIdentity();
  const weaponStatus = usePlayerWeaponStatus();

  return (
    <HudPanel
      className={`pointer-events-none ${compact ? layout.mobileVehiclePanel : layout.desktopVehiclePanel}`}
      aria-label="Vehicle status"
    >
      <AmmoCounter
        current={stats.currentAmmo}
        capacity={maxAmmo}
        reserve={stats.reserveAmmo}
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
