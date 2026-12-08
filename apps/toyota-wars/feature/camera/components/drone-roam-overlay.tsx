"use client";

import { useState } from "react";
import { useCameraModeActions } from "@/store/camera-mode/camera-mode-selectors";
import { useViewport } from "@/context/viewport-context";
import { useSquadOrders } from "@/store/combat/combat-selectors";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import { useTutorialSquadGates } from "@/store/tutorial/tutorial-gates-selectors";
import {
  ALLY_ATTACK_MODE,
  FIRE_DESIGNATION_GROUP,
  SQUAD_DIRECTIVE,
} from "@/lib/squad/squad.types";
import { SquadControls } from "@/feature/combat/components/squad-controls";
import { HudButton, HudPanel } from "@/feature/hud/components/hud-parts";
import { useDroneRoam } from "../drone-roam.context";
import { DroneRoamTouchControls } from "./drone-roam-touch-controls";
import styles from "./drone-roam-overlay.module.css";

export function DroneRoamOverlay() {
  const { cycleMode } = useCameraModeActions();
  const { isTouch } = useViewport();
  const { requestCommand, rotate } = useDroneRoam();
  const { canCommand } = useTutorialSquadGates();
  const { allyMoveOrder, attackOrder, fireDesignation } = useSquadOrders();
  const allyDirective = useCombatStore((state) => state.allyDirective);
  const [squadOpen, setSquadOpen] = useState(false);

  const type63Mission =
    fireDesignation?.group === FIRE_DESIGNATION_GROUP.TYPE63
      ? fireDesignation
      : null;
  const moveStatus = type63Mission
    ? type63Mission.targetId
      ? "T63 FIRE → TARGET"
      : `T63 FIRE → (${Math.round(type63Mission.point.x)}, ${Math.round(type63Mission.point.z)})`
    : allyMoveOrder
      ? `MOVE → (${Math.round(allyMoveOrder.point.x)}, ${Math.round(allyMoveOrder.point.z)})`
      : attackOrder?.mode === ALLY_ATTACK_MODE.FOCUS
        ? `FOCUS ${attackOrder.targetId ? "ENEMY" : "SEEK"}`
        : attackOrder?.mode === ALLY_ATTACK_MODE.SEEK
          ? "SEEK"
          : allyDirective === SQUAD_DIRECTIVE.ADVANCE
            ? "ADVANCE"
            : "HOLD";

  return (
    <>
      <div className={styles.frame} aria-hidden="true">
        <span className={`${styles.corner} ${styles.topLeft}`} />
        <span className={`${styles.corner} ${styles.topRight}`} />
        <span className={`${styles.corner} ${styles.bottomLeft}`} />
        <span className={`${styles.corner} ${styles.bottomRight}`} />
      </div>
      <div className={styles.crosshair} aria-hidden="true" />
      <div className={styles.status}>
        <span className={styles.label}>RECON DRONE</span>
        <span className={styles.label}> {moveStatus}</span>
        {!isTouch && (
          <span className={styles.label}>SPACE CMD · M MARK · R ROTATE</span>
        )}
        <HudButton
          className={styles.exitButton}
          shortcut="V"
          onClick={cycleMode}
        >
          EXIT
        </HudButton>
      </div>
      {!isTouch && (
        <HudPanel
          className={`${styles.squadPanel} pointer-events-auto`}
          aria-label="Squad controls"
        >
          <span className={styles.squadTitle}>SQUAD CONTROLS</span>
          <SquadControls />
        </HudPanel>
      )}
      {isTouch && <DroneRoamTouchControls />}
      {isTouch && squadOpen && (
        <div
          className={styles.squadSheet}
          role="dialog"
          aria-label="Squad controls"
        >
          <div className={styles.squadSheetHeader}>
            <span>SQUAD CONTROLS</span>
            <HudButton
              className={styles.squadClose}
              onClick={() => setSquadOpen(false)}
            >
              CLOSE
            </HudButton>
          </div>
          <div className={styles.squadSheetBody}>
            <SquadControls />
          </div>
        </div>
      )}
      <div className={styles.commandButtons}>
        <HudButton
          className={styles.commandButton}
          active={Boolean(allyMoveOrder)}
          disabled={!canCommand}
          onClick={() => requestCommand("move")}
        >
          MOVE
        </HudButton>
        <HudButton
          className={styles.commandButton}
          active={Boolean(attackOrder) && !allyMoveOrder}
          disabled={!canCommand}
          onClick={() => requestCommand("attack")}
        >
          ATTACK
        </HudButton>
        <HudButton
          className={styles.commandButton}
          active={Boolean(type63Mission)}
          disabled={!canCommand}
          onClick={() => requestCommand("type63")}
        >
          T63 FIRE
        </HudButton>
        <HudButton
          className={styles.commandButton}
          onClick={() => requestCommand("mark")}
        >
          MARK
        </HudButton>
        <HudButton className={styles.commandButton} onClick={() => rotate(1)}>
          ROTATE
        </HudButton>
        {isTouch && (
          <HudButton
            className={styles.commandButton}
            active={squadOpen}
            aria-expanded={squadOpen}
            onClick={() => setSquadOpen((open) => !open)}
          >
            SQUAD
          </HudButton>
        )}
      </div>
    </>
  );
}
