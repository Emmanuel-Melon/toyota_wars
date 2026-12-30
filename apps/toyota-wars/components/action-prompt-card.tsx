"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import styles from "./action-prompt-card.module.css";

export interface PromptKeyItem {
  id: string;
  /** Keycap label shown inside the glowing ring (e.g. "V", "E", "Space") */
  label: string;
  /** Optional accessible action description */
  actionLabel?: string;
  /** Optional touch/button accessible label */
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
  /** Optional icon rendered in the left slot (e.g. <ReconDroneIcon />) */
  icon?: ReactNode;
  /** Optional small uppercase eyebrow label above the title */
  kicker?: string;
  /** Main prompt heading */
  title: string;
  /** Supporting instruction copy */
  detail: string;
  /** Keycap / action items rendered on the right */
  keys: PromptKeyItem[];
  /** Positioning preset; defaults to the top-left tactical banner */
  placement?: "top-left" | "bottom-center";
  /** Insets the top-left banner inside the 95vw×95dvh drone frame */
  inFrame?: boolean;
  /** True on touch devices to render tappable key badges */
  isTouch?: boolean;
  /** Optional extra className on the outer motion wrapper */
  className?: string;
  /** Optional extra className on the inner panel */
  panelClassName?: string;
}

function PromptRingSvg() {
  return (
    <svg viewBox="0 0 60 60" className={styles.ringSvg} aria-hidden="true">
      <circle cx="30" cy="30" r="25" className={styles.ringTrack} />
      <circle
        cx="30"
        cy="30"
        r="25"
        strokeDasharray="116 42"
        transform="rotate(-90 30 30)"
        className={styles.ringArc}
      />
    </svg>
  );
}

export function ActionPromptCard({
  visible,
  promptKey,
  icon,
  kicker,
  title,
  detail,
  keys,
  placement = "top-left",
  inFrame = false,
  isTouch = false,
  className,
  panelClassName,
}: ActionPromptCardProps) {
  const isTopLeft = placement === "top-left";

  return (
    <AnimatePresence initial={false}>
      {visible ? (
        <motion.div
          key={promptKey}
          className={cn(
            styles.wrap,
            isTopLeft
              ? inFrame
                ? styles.topLeftInFrame
                : styles.topLeft
              : styles.bottomCenter,
            className,
          )}
          aria-live="polite"
          initial={
            isTopLeft
              ? { opacity: 0, x: -16, scale: 0.98 }
              : { opacity: 0, y: 16, scale: 0.98 }
          }
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          exit={
            isTopLeft
              ? { opacity: 0, x: -12, scale: 0.98 }
              : { opacity: 0, y: 12, scale: 0.98 }
          }
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className={cn(styles.panel, panelClassName)}>
            {icon ? (
              <>
                <div className={styles.iconSlot} aria-hidden="true">
                  {icon}
                </div>
                <span className={styles.divider} aria-hidden="true" />
              </>
            ) : null}

            <div className={styles.copy}>
              {kicker ? <span className={styles.kicker}>{kicker}</span> : null}
              <div className={styles.title}>{title}</div>
              <p className={styles.detail}>{detail}</p>
            </div>

            {keys.length > 0 ? (
              <div className={styles.keyRow}>
                {keys.map((item) => {
                  const interactive = Boolean(item.onPress);
                  const ariaLabel =
                    item.buttonLabel ??
                    item.actionLabel ??
                    `Press ${item.label}`;

                  if (interactive) {
                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={item.disabled}
                        aria-label={ariaLabel}
                        className={cn(
                          styles.keyBadge,
                          styles.keyBadgeButton,
                          item.pressed && styles.pressed,
                        )}
                        onClick={item.onPress}
                      >
                        <PromptRingSvg />
                        <span className={styles.keycap}>
                          {isTouch && item.label.length > 3
                            ? item.label.slice(0, 3)
                            : item.label}
                        </span>
                      </button>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        styles.keyBadge,
                        item.pressed && styles.pressed,
                      )}
                      aria-label={ariaLabel}
                    >
                      <PromptRingSvg />
                      <kbd className={styles.keycap}>{item.label}</kbd>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
