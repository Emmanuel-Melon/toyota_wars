import { memo, type ReactNode } from "react";
import { motion } from "framer-motion";
import styles from "./ammo-counter.module.css";

type AmmoCounterProps = {
  current: number;
  capacity: number;
  reserve?: number;
  heat?: number;
  reloading?: boolean;
  overheated?: boolean;
  reloadRemaining?: number;
  label?: string;
  icon?: ReactNode;
  maxPips?: number;
  compact?: boolean;
};

const LOW_THRESHOLD = 0.25;

const Pip = memo(function Pip({ fill }: { fill: number }) {
  return (
    <span className={styles.pip} aria-hidden="true">
      <motion.span
        className={styles.pipFill}
        initial={false}
        animate={{ scaleY: Math.min(1, Math.max(0, fill)) }}
        transition={{ duration: 0.12, ease: "linear" }}
        style={{ transformOrigin: "bottom" }}
      />
    </span>
  );
});

export function AmmoCounter({
  current,
  capacity,
  reserve,
  heat = 0,
  reloading = false,
  overheated = false,
  reloadRemaining = 0,
  label = "AMMO",
  icon,
  maxPips = 20,
  compact = false,
}: AmmoCounterProps) {
  const cap = Math.max(1, capacity);
  const pips = Math.max(1, Math.min(maxPips, cap));
  const perPip = cap / pips;
  const ammoState =
    current <= 0 ? "empty" : current / cap <= LOW_THRESHOLD ? "low" : "ok";
  const state = overheated ? "overheat" : reloading ? "reload" : ammoState;

  return (
    <div
      className={styles.root}
      data-state={state}
      data-compact={compact ? "true" : undefined}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={cap}
      aria-valuenow={current}
    >
      {icon && !compact ? (
        <>
          <div className={styles.iconSlot} aria-hidden="true">
            {icon}
          </div>
          <span className={styles.divider} aria-hidden="true" />
        </>
      ) : null}

      <div className={styles.telemetry}>
        <div className={styles.header}>
          <span className={styles.label}>{label}</span>
          <span className={styles.count}>
            <span className={styles.current}>{current}</span>
            <span className={styles.capacity}>/ {cap}</span>
          </span>
        </div>
        <div className={styles.row}>
          {Array.from({ length: pips }, (_, i) => (
            <Pip
              key={i}
              fill={Math.min(1, Math.max(0, (current - i * perPip) / perPip))}
            />
          ))}
        </div>
        <div className={styles.meta}>
          {typeof reserve === "number" ? (
            <span className={styles.reserve}>RES {reserve}</span>
          ) : null}
          <span className={styles.status}>
            {overheated
              ? "OVERHEAT"
              : reloading
                ? `RELOAD ${reloadRemaining.toFixed(1)}S`
                : "READY"}
          </span>
        </div>
        <div className={styles.heatTrack} aria-label="Weapon heat">
          <span
            className={styles.heatFill}
            style={{ width: `${Math.min(100, Math.max(0, heat * 100))}%` }}
          />
        </div>
      </div>
    </div>
  );
}
