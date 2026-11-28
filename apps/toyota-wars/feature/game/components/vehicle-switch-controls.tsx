"use client";

import { COMBAT_CONFIG } from "@toyota/combat";
import { useCombat } from "@/context/combat-context";
import { usePlayer } from "@/context/player-context";
import styles from "./vehicle-switch-controls.module.css";

export function VehicleSwitchControls() {
  const {
    units,
    health,
    controlledUnitId,
    requestVehicleSwitch,
    playerCompanionId,
  } = useCombat();
  const { destroyed, paused } = usePlayer();
  const hasSwitchTarget = units.some(
    (unit) =>
      unit.team === "ally" &&
      unit.kind === "tank" &&
      unit.id !== controlledUnitId &&
      unit.id !== playerCompanionId &&
      (health[unit.id] ?? unit.maxHealth) > 0,
  );
  const canReturn =
    playerCompanionId !== null &&
    controlledUnitId !== COMBAT_CONFIG.PLAYER_ID &&
    (health[playerCompanionId] ?? 0) > 0;

  return (
    <div className={styles.controls}>
      <button
        type="button"
        className={styles.button}
        title="Switch to the next living ally vehicle (B)"
        disabled={destroyed || paused || !hasSwitchTarget}
        onClick={() => requestVehicleSwitch("cycle")}
      >
        Switch <span className={styles.hint}>B</span>
      </button>
      <button
        type="button"
        className={styles.button}
        title="Return to your original vehicle (N)"
        disabled={destroyed || paused || !canReturn}
        onClick={() => requestVehicleSwitch("return")}
      >
        Return <span className={styles.hint}>N</span>
      </button>
    </div>
  );
}
