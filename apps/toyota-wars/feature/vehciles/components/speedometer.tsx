"use client";

import { useEffect, useRef } from "react";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import layout from "@/feature/hud/components/hud-layout.module.css";
import { cn } from "@/lib/utils";

const MAX_KMH = 80; // TODO: take from vehicle config
const DIGITS = 3;

export function Speedometer({ compact = false }: { compact?: boolean }) {
  const playerApi = usePlayerStoreApi();
  const zerosRef = useRef<HTMLSpanElement>(null);
  const valueRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const motionRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    let frame = 0;
    let last = -1;

    const update = () => {
      const { playerBody } = playerApi.getState();
      const speed = Math.abs(playerBody.speedKmh);
      const rounded = Math.round(speed);

      if (rounded !== last) {
        last = rounded;
        const value = String(rounded);
        const zeros = "0".repeat(Math.max(0, DIGITS - value.length));
        if (zerosRef.current) zerosRef.current.textContent = zeros;
        if (valueRef.current) valueRef.current.textContent = value;
        if (barRef.current) {
          barRef.current.style.transform = `scaleX(${Math.min(1, speed / MAX_KMH)})`;
        }
        if (motionRef.current) {
          motionRef.current.style.opacity = speed > 1 ? "0.95" : "0.3";
        }
      }
      frame = requestAnimationFrame(update);
    };

    frame = requestAnimationFrame(update);
    return () => cancelAnimationFrame(frame);
  }, [playerApi]);

  const digits = (
    <span
      className={
        compact
          ? "text-[18px] font-bold leading-none text-[#f5f0e3]"
          : "text-[24px] font-bold leading-none tracking-[-0.04em] text-[#f5f0e3] drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]"
      }
    >
      <span ref={zerosRef} className="text-[#ebe6d8]/25">
        00
      </span>
      <span ref={valueRef}>0</span>
    </span>
  );

  return (
    <div
      className={cn(
        "pointer-events-none select-none",
        compact ? layout.mobileSpeed : layout.mapSpeed,
      )}
      aria-label="Speed"
    >
      {/* Dark-glass tactical plate matching ActionPromptCard */}
      <div
        className={cn(
          "relative rounded-[2px] border-y border-y-[rgb(176_164_126/0.3)] backdrop-blur-[4px] shadow-[0_6px_18px_rgba(0,0,0,0.4)]",
          compact
            ? "border-r-2 border-r-[#f0a846]/70 bg-[linear-gradient(270deg,rgba(26,32,22,0.88)_0%,rgba(28,34,24,0.72)_75%,rgba(28,34,24,0)_100%)] px-2.5 py-1.5"
            : "border-l-2 border-l-[#f0a846]/75 bg-[linear-gradient(90deg,rgba(26,32,22,0.88)_0%,rgba(28,34,24,0.72)_78%,rgba(28,34,24,0)_100%)] py-2 pr-4 pl-3",
        )}
      >
        {compact ? (
          <div className="flex items-baseline justify-end gap-1.5 font-mono tabular-nums">
            {digits}
            <span className="font-sans text-[9px] font-semibold tracking-[0.12em] text-[#ebe6d8]/65">
              KM/H
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <svg
              ref={motionRef}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              className="h-5 w-5 shrink-0 text-[#f0a846] opacity-30 transition-opacity duration-150"
              aria-hidden="true"
            >
              <path d="M3 8h11" />
              <path d="M3 13h15" />
              <path d="M3 18h8" />
            </svg>
            <span
              className="h-7 w-[1px] shrink-0 bg-[linear-gradient(180deg,transparent_0%,rgba(218,208,178,0.28)_20%,rgba(218,208,178,0.28)_80%,transparent_100%)]"
              aria-hidden="true"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                {digits}
                <span className="font-sans text-[9px] font-semibold tracking-[0.14em] text-[#ebe6d8]/62">
                  KM/H
                </span>
              </div>
              <div className="h-[3.5px] w-full overflow-hidden rounded-[2px] bg-black/60 ring-1 ring-white/10">
                <div
                  ref={barRef}
                  className="h-full origin-left bg-gradient-to-r from-[#d6cbb3] to-[#f0a846]"
                  style={{ transform: "scaleX(0)" }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
