// apps/toyota-wars/feature/camera/components/drone-roam-squad-drawer.tsx
"use client";

import { useViewport } from "@/context/viewport-context";
import { SquadControls } from "@/feature/combat/components/squad-controls";
import { HudButton, HudPanel } from "@/feature/hud/components/hud-parts";
import styles from "./drone-roam-overlay.module.css";

interface DroneRoamSquadDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function DroneRoamSquadDrawer({
  open,
  onClose,
}: DroneRoamSquadDrawerProps) {
  const { isTouch } = useViewport();

  if (!isTouch) {
    return (
      <HudPanel
        className={`pointer-events-auto fixed top-16 right-4 z-20 flex flex-col gap-2 ${styles.squadPanel}`}
        aria-label="Squad controls"
      >
        <span
          className={`text-xs font-semibold tracking-wider uppercase ${styles.squadTitle}`}
        >
          SQUAD CONTROLS
        </span>
        <SquadControls />
      </HudPanel>
    );
  }

  if (!open) {
    return null;
  }

  return (
    <div
      className={`pointer-events-auto fixed inset-x-3 bottom-20 z-30 flex flex-col ${styles.squadSheet}`}
      role="dialog"
      aria-label="Squad controls"
    >
      <div
        className={`flex items-center justify-between border-b px-3 py-2 text-xs font-semibold tracking-wider uppercase ${styles.squadSheetHeader}`}
      >
        <span>SQUAD CONTROLS</span>
        <HudButton className={styles.squadClose} onClick={onClose}>
          CLOSE
        </HudButton>
      </div>
      <div className={`p-3 ${styles.squadSheetBody}`}>
        <SquadControls />
      </div>
    </div>
  );
}
