"use client";

import { useState } from "react";
import { AimCameraControls } from "@/feature/controls/components/aim-camera-controls";
import { TUTORIAL_STEP_COUNT } from "@/feature/game/tutorial/tutorial-steps";
import type { GameState } from "@/feature/game/game.types";
import styles from "./tactical-drawer.module.css";

export function TacticalDrawer({ game }: { game: GameState }) {
  const [open, setOpen] = useState(false);
  const showContinue =
    game.tutorialActive && game.tutorialStep >= TUTORIAL_STEP_COUNT;

  return (
    <>
      <div className={styles.topCluster}>
        <button
          type="button"
          className={styles.trigger}
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
        >
          Aim
        </button>
        {showContinue && (
          <button
            type="button"
            className={styles.trigger}
            onClick={game.endTutorial}
          >
            Continue
          </button>
        )}
        <button
          type="button"
          className={styles.trigger}
          onClick={() => game.setMode("menu")}
        >
          Menu
        </button>
      </div>

      {open && (
        <div className={styles.sheet} role="dialog" aria-label="Aim and camera">
          <div className={styles.sheetHeader}>
            <span>AIM &amp; CAMERA</span>
            <button
              type="button"
              className={styles.close}
              onClick={() => setOpen(false)}
              aria-label="Close aim and camera controls"
            >
              ×
            </button>
          </div>
          <div className={styles.sheetBody}>
            <AimCameraControls />
          </div>
        </div>
      )}
    </>
  );
}
