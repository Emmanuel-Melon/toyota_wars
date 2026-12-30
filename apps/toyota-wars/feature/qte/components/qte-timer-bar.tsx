"use client";

import styles from "./qte-overlay.module.css";

interface QteTimerBarProps {
  durationMs: number;
}

export function QteTimerBar({ durationMs }: QteTimerBarProps) {
  return (
    <div className="absolute bottom-[12%] left-1/2 w-[min(420px,calc(100vw-48px))] -translate-x-1/2">
      <div className="h-[4px] overflow-hidden bg-ui-secondary/25">
        <span
          className={styles.progressFill}
          style={{
            animationDuration: `${durationMs}ms`,
            animationPlayState: "running",
          }}
        />
      </div>
      <div className="mt-2 text-center font-mono text-[10px] font-semibold tracking-[0.18em] text-ui-text/60 uppercase">
        ESC TO SKIP
      </div>
    </div>
  );
}
