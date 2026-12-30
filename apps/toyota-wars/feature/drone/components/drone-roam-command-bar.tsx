"use client";

import { useViewport } from "@/context/viewport-context";
import { useSquadOrders } from "@/store/combat/combat-selectors";
import { useDroneSignal } from "@/store/drone-signal/drone-signal-store";
import { DRONE_SIGNAL_CONFIG } from "../drone.config";
import { useTutorialSquadGates } from "@/store/tutorial/tutorial-gates-selectors";
import { FIRE_DESIGNATION_GROUP } from "@/lib/squad/squad.types";
import { CommandButton } from "@/feature/combat/components/command-button";
import { useDroneRoam } from "./drone-roam.context";
import styles from "./drone-roam-overlay.module.css";
import { CommandBarItem } from "../drone.types";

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

  const items: CommandBarItem[] = [
    {
      id: "move",
      label: "MOVE",
      shortcut: "space",
      active: Boolean(allyMoveOrder),
      disabled: commandsDisabled,
      onClick: () => requestCommand("move"),
    },
    {
      id: "attack",
      label: "ATTACK",
      shortcut: "space",
      active: Boolean(attackOrder) && !allyMoveOrder,
      disabled: commandsDisabled,
      onClick: () => requestCommand("attack"),
    },
    {
      id: "type63",
      label: "T63 FIRE",
      shortcut: "g",
      active: hasType63Mission,
      disabled: commandsDisabled,
      onClick: () => requestCommand("type63"),
    },
    {
      id: "mark",
      label: "MARK",
      shortcut: "m",
      disabled: signalLost,
      onClick: () => requestCommand("mark"),
    },
    {
      id: "rotate",
      label: "ROTATE",
      shortcut: "r",
      onClick: () => rotate(1),
    },
    ...(isTouch
      ? [
          {
            id: "squad",
            label: "SQUAD",
            active: squadOpen,
            ariaExpanded: squadOpen,
            onClick: onToggleSquad,
          } satisfies CommandBarItem,
        ]
      : []),
  ];

  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-20 flex flex-col space-y-2">
      {items.map((item) => (
        <CommandButton
          key={item.id}
          className={`pointer-events-auto justify-start ${styles.commandButton}`}
          label={item.label}
          shortcut={item.shortcut}
          active={item.active}
          disabled={item.disabled}
          aria-expanded={item.ariaExpanded}
          onClick={item.onClick}
        />
      ))}
    </div>
  );
}
