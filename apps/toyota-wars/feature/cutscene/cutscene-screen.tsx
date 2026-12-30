"use client";

import { useEffect } from "react";
import {
  useMissionFlow,
  useMissionFlowRunner,
} from "../mission-flow/mission-flow.context";
import { CutsceneCaptionBlock } from "./components/CutsceneCaptionBlock";
import { playDialogueLine, stopDialogueLine } from "@/lib/audio/dialogue-audio";

export function CutsceneScreen() {
  const flow = useMissionFlow();
  const runner = useMissionFlowRunner();
  const dialogueAudio = flow.dialogueAudio ?? null;

  const handleLineEnter = () => {
    if (dialogueAudio) playDialogueLine(dialogueAudio);
  };

  useEffect(() => () => stopDialogueLine(), []);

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
        onLineEnter={handleLineEnter}
      />
    </div>
  );
}
