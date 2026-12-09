// apps/toyota-wars/feature/camera/components/drone-roam-command-bar.tsx
"use client";

import { useViewport } from "@/context/viewport-context";
import { useSquadOrders } from "@/store/combat/combat-selectors";
import { useDroneSignal } from "@/store/drone-signal/drone-signal-store";
import { DRONE_SIGNAL_CONFIG } from "../camera.config";
import { useTutorialSquadGates } from "@/store/tutorial/tutorial-gates-selectors";
import { FIRE_DESIGNATION_GROUP } from "@/lib/squad/squad.types";
import { CommandButton } from "@/feature/combat/components/command-button";
import { useDroneRoam } from "../drone-roam.context";
import styles from "./drone-roam-overlay.module.css";

interface DroneRoamCommandBarProps {
  squadOpen: boolean;
  onToggleSquad: () => void;
}

export function DroneRoamCommandBar({
  squadOpen,
  onToggleSquad,
}: DroneRoamCommandBarProps) {
  const { isTouch } = useViewport();
  const { requestCommand, rotate } = useDroneRoam();
  const { canCommand } = useTutorialSquadGates();
  const { allyMoveOrder, attackOrder, fireDesignation } = useSquadOrders();
  const signalLost = useDroneSignal(
    (s) => s.jammingLevel >= DRONE_SIGNAL_CONFIG.lostThreshold,
  );
  const commandsDisabled = !canCommand || signalLost;

  const hasType63Mission =
    fireDesignation?.group === FIRE_DESIGNATION_GROUP.TYPE63;

  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-20 flex flex-col space-y-2">
      <CommandButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        label="MOVE"
        shortcut="space"
        active={Boolean(allyMoveOrder)}
        disabled={commandsDisabled}
        onClick={() => requestCommand("move")}
      />
      <CommandButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        label="ATTACK"
        shortcut="space"
        active={Boolean(attackOrder) && !allyMoveOrder}
        disabled={commandsDisabled}
        onClick={() => requestCommand("attack")}
      />
      <CommandButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        label="T63 FIRE"
        shortcut="g"
        active={hasType63Mission}
        disabled={commandsDisabled}
        onClick={() => requestCommand("type63")}
      />
      <CommandButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        label="MARK"
        shortcut="m"
        disabled={signalLost}
        onClick={() => requestCommand("mark")}
      />
      <CommandButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        label="ROTATE"
        shortcut="r"
        onClick={() => rotate(1)}
      />
      {isTouch && (
        <CommandButton
          className={`pointer-events-auto justify-start ${styles.commandButton}`}
          label="SQUAD"
          active={squadOpen}
          aria-expanded={squadOpen}
          onClick={onToggleSquad}
        />
      )}
    </div>
  );
}
