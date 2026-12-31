"use client";

import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { getRadioSnapshot, subscribeRadio } from "@/lib/radio/radio.store";
import { TacticalRadioIcon } from "@/components/TacticalRadioIcon";
import { cn } from "@/lib/utils";
import styles from "./radio-feed.module.css";

function SignalBars() {
  return (
    <div className={styles.waveform} aria-hidden="true">
      <span className={styles.bar} />
      <span className={styles.bar} />
      <span className={styles.bar} />
      <span className={styles.bar} />
    </div>
  );
}

export function RadioFeed() {
  const messages = useSyncExternalStore(
    subscribeRadio,
    getRadioSnapshot,
    getRadioSnapshot,
  );
  const active = messages[0] ?? null;

  return (
    <div className={cn(styles.feed, "pointer-events-none")}>
      <AnimatePresence mode="wait" initial={false}>
        {active ? (
          <motion.div
            key={active.id}
            role="status"
            aria-label="Radio transmission"
            aria-live="polite"
            className={cn(
              styles.panel,
              active.priority === "urgent" && styles.urgent,
              active.channel === "ally" && styles.ally,
            )}
            initial={{ opacity: 0, y: -14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          >
            <div className={styles.iconSlot} aria-hidden="true">
              <TacticalRadioIcon className={styles.radioIcon} />
            </div>

            <span className={styles.divider} aria-hidden="true" />

            <div className={styles.copy}>
              <div className={styles.meta}>
                <span className={styles.dot} />
                <span className={styles.callsign}>{active.callsign}</span>
                <span className={styles.sep} aria-hidden="true">
                  ·
                </span>
                <span className={styles.title}>{active.title}</span>
              </div>
              <p className={styles.body}>{active.body}</p>
            </div>

            <SignalBars />
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
