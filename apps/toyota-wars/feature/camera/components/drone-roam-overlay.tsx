// apps/toyota-wars/feature/camera/components/drone-roam-overlay.tsx
"use client";

import { useState } from "react";
import { useViewport } from "@/context/viewport-context";
import { DroneRoamTouchControls } from "./drone-roam-touch-controls";
import { DroneRoamReticle } from "./drone-roam-reticle";
import { DroneRoamStatusBar } from "./drone-roam-status-bar";
import { DroneRoamSquadDrawer } from "./drone-roam-squad-drawer";
import { DroneRoamCommandBar } from "./drone-roam-command-bar";

export function DroneRoamOverlay() {
  const { isTouch } = useViewport();
  const [squadOpen, setSquadOpen] = useState(false);

  return (
    <div className="pointer-events-none fixed top-1/2 left-1/2 z-20 h-[95dvh] w-[95vw] -translate-x-1/2 -translate-y-1/2">
      <DroneRoamReticle />
      <DroneRoamStatusBar />
      <DroneRoamSquadDrawer
        open={squadOpen}
        onClose={() => setSquadOpen(false)}
      />
      {isTouch && <DroneRoamTouchControls />}
      <DroneRoamCommandBar
        squadOpen={squadOpen}
        onToggleSquad={() => setSquadOpen((open) => !open)}
      />
    </div>
  );
}
