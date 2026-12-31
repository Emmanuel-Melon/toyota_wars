"use client";

import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { getRadioSnapshot, subscribeRadio } from "@/lib/radio/radio.store";
import { cn } from "@/lib/utils";
import styles from "./radio-feed.module.css";

const MAX_VISIBLE = 2;

export function RadioFeed() {
  const messages = useSyncExternalStore(
    subscribeRadio,
    getRadioSnapshot,
    getRadioSnapshot,
  );
  const visible = messages.slice(0, MAX_VISIBLE);

  return (
    <AnimatePresence initial={false}>
      {visible.length > 0 ? (
        <motion.div
          key="radio-feed"
          className={cn(styles.feed, "pointer-events-none")}
          initial={{ opacity: 0, x: -16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className={styles.panel} role="log" aria-label="Radio" aria-live="polite">
            <div className={styles.header}>
              <span className={styles.dot} />
              <span>COMMS · RX</span>
            </div>
            <div className={styles.messages}>
              <AnimatePresence initial={false}>
                {visible.map((message, index) => (
                  <motion.div
                    key={message.id}
                    layout
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6, height: 0 }}
                    transition={{ duration: 0.18, ease: "easeOut" }}
                    className={cn(
                      styles.message,
                      index === 0 && styles.latest,
                      message.priority === "urgent" && styles.urgent,
                      message.channel === "ally" && styles.ally,
                    )}
                  >
                    <div className={styles.meta}>
                      <span className={styles.callsign}>{message.callsign}</span>
                      <span className={styles.title}>{message.title}</span>
                    </div>
                    <div className={styles.body}>{message.body}</div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
