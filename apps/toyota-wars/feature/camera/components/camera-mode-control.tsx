// apps/toyota-wars/feature/camera/components/camera-mode-control.tsx
"use client";

import {
  useCameraModeActions,
  useCameraModeValue,
} from "@/store/camera-mode/camera-mode-selectors";
import { useCombatRadarOnline } from "@/store/combat/combat-selectors";
import { useViewport } from "@/context/viewport-context";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { HudButton, HudStatRow } from "@/feature/hud/components/hud-parts";
import { nextCameraMode, type CameraMode } from "../camera.types";

const MODE_LABELS: Record<CameraMode, string> = {
  chase: "DRIVE",
  drone: "DRONE",
};

export function CameraModeControl() {
  const mode = useCameraModeValue();
  const { cycleMode } = useCameraModeActions();
  const radarOnline = useCombatRadarOnline();
  const { isTouch } = useViewport();
  const { phase } = useMissionFlow();
  const flowActive = phase !== "gameplay";
  const desktopRoam = !isTouch;

  const nextMode: CameraMode = !radarOnline ? "chase" : nextCameraMode(mode);
  const handleClick = () => {
    if (flowActive || !radarOnline) return;
    cycleMode();
  };

  return (
    <HudStatRow
      label="CAM · V"
      value={
        <HudButton
          active={!flowActive && radarOnline && mode !== "chase"}
          disabled={flowActive || !radarOnline}
          onClick={handleClick}
          aria-pressed={!flowActive && radarOnline && mode !== "chase"}
          aria-label={
            flowActive
              ? "Camera controls are locked during the sequence."
              : radarOnline
                ? `Camera mode: ${MODE_LABELS[mode]}. Switch to ${MODE_LABELS[nextMode]} mode.`
                : "Camera mode: chase. Radar offline; drone unavailable."
          }
          title={
            flowActive
              ? "Camera controls are locked during the sequence."
              : radarOnline
                ? desktopRoam
                  ? "Cycle camera mode (V). Drone: WASD move, Q/E altitude, Space/click command."
                  : "Toggle camera mode"
                : "Radar offline; drone camera unavailable."
          }
          className="flex-none px-3"
        >
          {radarOnline ? MODE_LABELS[mode] : "NO RADAR"}
        </HudButton>
      }
    />
  );
}
