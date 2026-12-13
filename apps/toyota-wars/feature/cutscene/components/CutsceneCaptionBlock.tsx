// apps/toyota-wars/feature/cutscene/components/CutsceneCaptionBlock.tsx
"use client";

import { AnimatePresence, motion } from "framer-motion";

interface CutsceneCaptionBlockProps {
  title?: string | null;
  speaker?: string | null;
  caption?: string | null;
  onLineEnter?: () => void;
}

export function CutsceneCaptionBlock({
  title,
  speaker,
  caption,
  onLineEnter,
}: CutsceneCaptionBlockProps) {
  const safeCaption = caption ?? "";
  const dialogKey = `${speaker ?? ""}::${safeCaption}`;

  return (
    <div className="absolute bottom-[6%] left-1/2 w-[min(720px,calc(100vw-48px))] -translate-x-1/2 text-center">
      {title ? (
        <div className="text-[10px] font-semibold tracking-[0.24em] text-ui-primary">
          {title}
        </div>
      ) : null}

      <AnimatePresence mode="wait">
        <motion.div
          key={dialogKey}
          initial={{ opacity: 0, y: 8, x: -6 }}
          animate={{ opacity: 1, y: 0, x: 0 }}
          exit={{ opacity: 0, y: -6, x: 6 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          onAnimationStart={onLineEnter}
          className="relative mt-3 inline-block max-w-full overflow-hidden px-1 text-[clamp(14px,2vw,20px)] font-bold leading-[1.5] tracking-[0.04em] text-ui-text"
        >
          {/* Telemetry scan sweep across each incoming line */}
          <motion.span
            aria-hidden="true"
            initial={{ x: "-100%", opacity: 0.85 }}
            animate={{ x: "220%", opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-ui-primary/35 to-transparent"
          />

          {speaker ? (
            <motion.span
              initial={{ opacity: 0.4 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="text-ui-primary"
            >
              {speaker}:{" "}
            </motion.span>
          ) : null}

          <motion.span
            initial={{ opacity: 0.35 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.24, delay: 0.05 }}
          >
            {safeCaption}
          </motion.span>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
