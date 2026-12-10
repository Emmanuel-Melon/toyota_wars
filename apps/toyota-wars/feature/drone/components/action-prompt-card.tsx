"use client";

import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import styles from "./drone-recon-prompt.module.css";

export interface PromptKeyItem {
  id: string;
  /** Keycap label shown to the user (e.g. "E", "Space", "V") */
  label: string;
  /** Optional action description beside the keycap on desktop */
  actionLabel?: string;
  /** Optional touch/button label when rendered as an interactive button */
  buttonLabel?: string;
  disabled?: boolean;
  pressed?: boolean;
  onPress?: () => void;
}

export interface ActionPromptCardProps {
  /** Controls visibility inside AnimatePresence */
  visible: boolean;
  /** Unique key per prompt/task instance so animations replay on change */
  promptKey: string;
  /** Small uppercase eyebrow/kicker label */
  kicker: string;
  /** Main prompt heading */
  title: string;
  /** Supporting instruction copy */
  detail: string;
  /** Keycap / action items to render */
  keys: PromptKeyItem[];
  /** True on touch devices to render clickable action buttons instead of static keycap hints */
  isTouch?: boolean;
  /** Optional extra className on the outer motion wrapper */
  className?: string;
  /** Optional extra className on the inner panel */
  panelClassName?: string;
}

export function ActionPromptCard({
  visible,
  promptKey,
  kicker,
  title,
  detail,
  keys,
  isTouch = false,
  className,
  panelClassName,
}: ActionPromptCardProps) {
  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          key={promptKey}
          className={cn(styles.wrap, className)}
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className={cn(styles.panel, panelClassName)}>
            <span className={styles.kicker}>{kicker}</span>
            <div className={styles.title}>{title}</div>
            <p className={styles.detail}>{detail}</p>

            {isTouch ? (
              <div className={styles.keyRow}>
                {keys.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    aria-label={item.buttonLabel ?? `Press ${item.label}`}
                    className={cn(
                      styles.action,
                      item.pressed && styles.pressed,
                    )}
                    onClick={item.onPress}
                  >
                    {item.buttonLabel ?? item.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className={styles.keyRow}>
                {keys.map((item) =>
                  item.onPress ? (
                    <button
                      key={item.id}
                      type="button"
                      disabled={item.disabled}
                      aria-label={`Press ${item.label}`}
                      className={cn(
                        styles.key,
                        styles.keyButton,
                        item.pressed && styles.pressed,
                      )}
                      onClick={item.onPress}
                    >
                      {item.label}
                      {item.actionLabel ? (
                        <span className={styles.keyLabel}>{item.actionLabel}</span>
                      ) : null}
                    </button>
                  ) : (
                    <div
                      key={item.id}
                      className={cn(
                        styles.keyGroup,
                        item.pressed && styles.pressed,
                      )}
                    >
                      <kbd className={styles.key}>{item.label}</kbd>
                      {item.actionLabel ? (
                        <span className={styles.keyLabel}>{item.actionLabel}</span>
                      ) : null}
                    </div>
                  ),
                )}
              </div>
            )}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}