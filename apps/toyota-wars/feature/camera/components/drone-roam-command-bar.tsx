// apps/toyota-wars/feature/camera/components/drone-roam-command-bar.tsx
"use client";

import { useViewport } from "@/context/viewport-context";
import { useSquadOrders } from "@/store/combat/combat-selectors";
import { useTutorialSquadGates } from "@/store/tutorial/tutorial-gates-selectors";
import { FIRE_DESIGNATION_GROUP } from "@/lib/squad/squad.types";
import { HudButton } from "@/feature/hud/components/hud-parts";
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

  const hasType63Mission =
    fireDesignation?.group === FIRE_DESIGNATION_GROUP.TYPE63;

  return (
    <div className="pointer-events-none fixed bottom-4 left-4 z-20 flex flex-col space-y-2">
      <HudButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        active={Boolean(allyMoveOrder)}
        disabled={!canCommand}
        onClick={() => requestCommand("move")}
      >
        MOVE
      </HudButton>
      <HudButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        active={Boolean(attackOrder) && !allyMoveOrder}
        disabled={!canCommand}
        onClick={() => requestCommand("attack")}
      >
        ATTACK
      </HudButton>
      <HudButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        active={hasType63Mission}
        disabled={!canCommand}
        onClick={() => requestCommand("type63")}
      >
        T63 FIRE
      </HudButton>
      <HudButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        onClick={() => requestCommand("mark")}
      >
        MARK
      </HudButton>
      <HudButton
        className={`pointer-events-auto justify-start ${styles.commandButton}`}
        onClick={() => rotate(1)}
      >
        ROTATE
      </HudButton>
      {isTouch && (
        <HudButton
          className={`pointer-events-auto justify-start ${styles.commandButton}`}
          active={squadOpen}
          aria-expanded={squadOpen}
          onClick={onToggleSquad}
        >
          SQUAD
        </HudButton>
      )}
    </div>
  );
}