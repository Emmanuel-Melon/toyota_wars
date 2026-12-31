"use client";

import { useCameraModeActions } from "@/store/camera-mode/camera-mode-selectors";
import { useSquadOrders } from "@/store/combat/combat-selectors";
import { useDroneSignal } from "@/store/drone-signal/drone-signal-store";
import { DRONE_SIGNAL_CONFIG } from "../drone.config";
import { useTutorialSquadGates } from "@/store/tutorial/tutorial-gates-selectors";
import { FIRE_DESIGNATION_GROUP } from "@/lib/squad/squad.types";
import { cn } from "@/lib/utils";
import { useDroneRoam } from "./drone-roam.context";
import styles from "./drone-roam-overlay.module.css";

interface HorizontalActionItem {
  id: string;
  keyLabel: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

export function DroneRoamCommandBar() {
  const { cycleMode } = useCameraModeActions();
  const { requestCommand, rotate } = useDroneRoam();
  const { canCommand } = useTutorialSquadGates();
  const { allyMoveOrder, attackOrder, fireDesignation } = useSquadOrders();
  const signalLost = useDroneSignal(
    (s) => s.jammingLevel >= DRONE_SIGNAL_CONFIG.lostThreshold,
  );
  const commandsDisabled = !canCommand || signalLost;

  const hasType63Mission =
    fireDesignation?.group === FIRE_DESIGNATION_GROUP.TYPE63;

  const items: HorizontalActionItem[] = [
    {
      id: "move",
      keyLabel: "SPACE",
      label: "MOVE",
      active: Boolean(allyMoveOrder),
      disabled: commandsDisabled,
      onClick: () => requestCommand("move"),
    },
    {
      id: "attack",
      keyLabel: "SPACE",
      label: "ATTACK",
      active: Boolean(attackOrder) && !allyMoveOrder,
      disabled: commandsDisabled,
      onClick: () => requestCommand("attack"),
    },
    {
      id: "type63",
      keyLabel: "G",
      label: "T63 FIRE",
      active: hasType63Mission,
      disabled: commandsDisabled,
      onClick: () => requestCommand("type63"),
    },
    {
      id: "mark",
      keyLabel: "M",
      label: "MARK",
      disabled: signalLost,
      onClick: () => requestCommand("mark"),
    },
    {
      id: "rotate",
      keyLabel: "R",
      label: "ROTATE",
      onClick: () => rotate(1),
    },
    {
      id: "exit",
      keyLabel: "V",
      label: "EXIT",
      onClick: cycleMode,
    },
  ];

  return (
    <div className={styles.bottomBarWrap}>
      <div className={styles.bottomBar} role="toolbar" aria-label="Drone actions">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={item.disabled}
            onClick={item.onClick}
            className={cn(
              styles.bottomAction,
              item.active && styles.bottomActionActive,
            )}
          >
            <kbd className={styles.keycap}>{item.keyLabel}</kbd>
            <span className={styles.actionLabel}>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
