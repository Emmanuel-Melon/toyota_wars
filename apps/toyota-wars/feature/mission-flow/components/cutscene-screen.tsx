"use client";

import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useMissionFlow, useMissionFlowRunner } from "../mission-flow.context";

interface CutsceneCaptionBlockProps {
  title?: string | null;
  speaker?: string | null;
  caption?: string | null;
}

function CutsceneCaptionBlock({
  title,
  speaker,
  caption,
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

export function CutsceneScreen() {
  const flow = useMissionFlow();
  const runner = useMissionFlowRunner();

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      runner.skip();
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [runner]);

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[14] text-ui-text"
      role="region"
      aria-label="Cutscene"
    >
      <div className="absolute inset-x-0 top-0 h-[12%]" />
      <div className="absolute inset-x-0 bottom-0 h-[24%]" />
      <button
        type="button"
        className="pointer-events-auto absolute right-6 top-6 border border-ui-secondary/40 bg-ui-panel/70 px-3 py-2 text-[10px] font-semibold tracking-[0.16em] text-ui-text/80"
        onClick={() => runner.skip()}
      >
        Skip · Esc
      </button>
      <CutsceneCaptionBlock
        title={flow.title}
        speaker={flow.speaker}
        caption={flow.caption}
      />
    </div>
  );
}