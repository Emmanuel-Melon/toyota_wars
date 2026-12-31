// apps/toyota-wars/feature/drone/screens/drone-roam-overlay.tsx
"use client";

import { motion } from "framer-motion";
import { useViewport } from "@/context/viewport-context";
import { DroneRoamTouchControls } from "../components/drone-roam-touch-controls";
import { DroneRoamReticle } from "../components/drone-roam-reticle";
import { DroneRoamStatusBar } from "../components/drone-roam-status-bar";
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
    scale: 1.02,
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
    scale: 0.98,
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

  return (
    <motion.div
      variants={overlayVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden select-none"
    >
      <DroneRoamReticle jammingLevel={jammingLevel} />
      <DroneRoamStatusBar />
      {isTouch && <DroneRoamTouchControls />}
      <DroneRoamCommandBar />
      <DroneRoamSignalLoss
        jammingLevel={jammingLevel}
        isJammed={isJammed}
        acquisitionDurationSec={acquisitionDurationSec}
      />
    </motion.div>
  );
}
