"use client";

import { useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HudPanel } from "@/feature/hud/components/hud-parts";
import { getRadioSnapshot, subscribeRadio } from "@/lib/radio/radio.store";
import { cn } from "@/lib/utils";
import styles from "./radio-feed.module.css";

export function RadioFeed() {
  const messages = useSyncExternalStore(
    subscribeRadio,
    getRadioSnapshot,
    getRadioSnapshot,
  );

  return (
    <AnimatePresence initial={false}>
      {messages.length > 0 ? (
        <motion.div
          key="radio-feed"
          className={cn(styles.feed, "pointer-events-none")}
          initial={{ opacity: 0, x: -18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        >
          <HudPanel role="log" aria-label="Radio" aria-live="polite">
            <div className={styles.header}>
              <span className={styles.dot} />
              <span>RADIO · RX</span>
              <span className={styles.count}>
                {messages.length.toString().padStart(2, "0")}
              </span>
            </div>
            <div className={styles.messages}>
              <AnimatePresence initial={false}>
                {messages.map((message, index) => (
                  <motion.div
                    key={message.id}
                    layout
                    initial={{ opacity: 0, y: -8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8, height: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className={cn(
                      styles.message,
                      index === 0 && styles.latest,
                      message.priority === "urgent" && styles.urgent,
                      message.channel === "ally" && styles.ally,
                    )}
                  >
                    <div className={styles.meta}>
                      <span>{message.callsign}</span>
                      <span>
                        {message.priority === "urgent" ? "PRIORITY" : "ROUTINE"}
                      </span>
                    </div>
                    <div className={styles.title}>{message.title}</div>
                    <div className={styles.body}>{message.body}</div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </HudPanel>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
