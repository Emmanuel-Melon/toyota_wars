// apps/toyota-wars/feature/camera/components/drone-roam-overlay.tsx
"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { useViewport } from "@/context/viewport-context";
import { DroneRoamTouchControls } from "../components/drone-roam-touch-controls";
import { DroneRoamReticle } from "../components/drone-roam-reticle";
import { DroneRoamStatusBar } from "../components/drone-roam-status-bar";
import { DroneRoamSquadDrawer } from "../components/drone-roam-squad-drawer";
import { DroneRoamCommandBar } from "../components/drone-roam-command-bar";
import { DroneRoamSignalLoss } from "./drone-roam-signal-loss";

interface DroneRoamOverlayProps {
  jammingLevel?: number;
  isJammed?: boolean;
  acquisitionDurationSec?: number;
}

const overlayVariants = {
  initial: {
    opacity: 0.55,
    scale: 1.025,
  },
  animate: {
    opacity: 1,
    scale: 1,
    transition: {
      duration: 0.28,
      ease: [0.16, 1, 0.3, 1] as const,
    },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    transition: {
      duration: 0.2,
      ease: [0.4, 0, 1, 1] as const,
    },
  },
};

export function DroneRoamOverlay({
  jammingLevel = 0,
  isJammed = false,
  acquisitionDurationSec = 0.42,
}: DroneRoamOverlayProps) {
  const { isTouch } = useViewport();
  const [squadOpen, setSquadOpen] = useState(false);

  return (
    <motion.div
      variants={overlayVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="pointer-events-none fixed top-1/2 left-1/2 z-20 h-[95dvh] w-[95vw] -translate-x-1/2 -translate-y-1/2"
    >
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
      <DroneRoamSignalLoss
        jammingLevel={jammingLevel}
        isJammed={isJammed}
        acquisitionDurationSec={acquisitionDurationSec}
      />
    </motion.div>
  );
}
