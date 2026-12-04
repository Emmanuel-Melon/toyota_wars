"use client";

import { useCameraModeActions } from "@/store/camera-mode/camera-mode-selectors";
import { useViewport } from "@/context/viewport-context";
import { useSquadOrders } from "@/store/combat/combat-selectors";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import { SQUAD_DIRECTIVE } from "@/lib/squad/squad.types";
import { ALLY_ATTACK_MODE } from "@/lib/squad/squad.types";
import { HudButton } from "@/feature/hud/components/hud-parts";
import { DroneRoamTouchControls } from "./drone-roam-touch-controls";
import styles from "./drone-roam-overlay.module.css";

export function DroneRoamOverlay() {
  const { cycleMode } = useCameraModeActions();
  const { isTouch } = useViewport();
  const {
    allyMoveOrder,
    issueAllyMove,
    clearAllyMoveOrder,
    attackOrder,
    issueAllyAttack,
    clearAllyAttackOrder,
  } = useSquadOrders();
  const { allyDirective, allyOrdersIssued } = useCombatStore((s) => ({
    allyDirective: s.allyDirective,
    allyOrdersIssued: s.allyOrdersIssued,
  }));

  const moveStatus =
    allyMoveOrder?.point
      ? `MOVE → (${Math.round(allyMoveOrder.point.x)}, ${Math.round(allyMoveOrder.point.z)})`
      : attackOrder?.mode === ALLY_ATTACK_MODE.FOCUS
        ? `FOCUS ${attackOrder.targetId ? "enemy" : "seek"}`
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
        <span className={styles.label}>RECON DRONE · ROAM</span>
        <span className={styles.label}> {moveStatus}</span>
        <HudButton
          className={styles.exitButton}
          shortcut="V"
          onClick={cycleMode}
        >
          EXIT
        </HudButton>
      </div>
      {isTouch && <DroneRoamTouchControls />}
      {allyOrdersIssued && (
        <div className="drone-command-buttons">
          <HudButton
            onClick={() => issueAllyMove({ x: 0, z: 200 })}
          >
            MOVE
          </HudButton>
          <HudButton
            onClick={() => issueAllyAttack(undefined)}
          >
            ATTACK
          </HudButton>
        </div>
      )}
    </>
  );
}
