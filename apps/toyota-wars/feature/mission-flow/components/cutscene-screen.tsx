"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useMissionFlow, useMissionFlowRunner } from "../mission-flow.context";

interface CutsceneCaptionBlockProps {
  title?: string | null;
  speaker?: string | null;
  caption?: string | null;
}

const CHAR_INTERVAL_MS = 22;

function CutsceneCaptionBlock({
  title,
  speaker,
  caption,
}: CutsceneCaptionBlockProps) {
  const [visibleChars, setVisibleChars] = useState(0);
  const dialogKey = `${speaker ?? ""}::${caption ?? ""}`;
  const safeCaption = caption ?? "";

  useEffect(() => {
    setVisibleChars(0);
    if (!safeCaption) return;

    let current = 0;
    const timer = window.setInterval(() => {
      current += 1;
      setVisibleChars(current);
      if (current >= safeCaption.length) {
        window.clearInterval(timer);
      }
    }, CHAR_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [dialogKey, safeCaption]);

  const typedCaption = safeCaption.slice(0, visibleChars);
  const isTyping = visibleChars < safeCaption.length;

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
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="mt-3 text-[clamp(14px,2vw,20px)] font-bold leading-[1.5] tracking-[0.04em] text-ui-text"
        >
          {speaker ? (
            <>
              <span className="text-ui-primary">{speaker}: </span>
              <span>{typedCaption}</span>
            </>
          ) : (
            <span>{typedCaption}</span>
          )}
          {isTyping ? (
            <motion.span
              aria-hidden="true"
              animate={{ opacity: [1, 0, 1] }}
              transition={{ duration: 0.7, repeat: Infinity, ease: "linear" }}
              className="ml-0.5 inline-block h-[0.95em] w-[2px] translate-y-[0.1em] bg-ui-primary align-baseline"
            />
          ) : null}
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