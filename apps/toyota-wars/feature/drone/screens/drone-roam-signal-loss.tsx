// apps/toyota-wars/feature/camera/components/drone-roam-signal-loss.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useAnimationFrame } from "framer-motion";

interface DroneRoamSignalLossProps {
  /** Normalized jamming intensity from 0 (clear) to 1 (total signal loss) */
  jammingLevel?: number;
  /** Optional boolean trigger if jamming is state-driven rather than distance-driven */
  isJammed?: boolean;
  /** Duration of initial weak-signal startup in seconds (0 to disable boot static) */
  acquisitionDurationSec?: number;
}

const INITIAL_BOOT_INTENSITY = 0.32;

function useBootSignalRamp(durationSec: number) {
  const [bootIntensity, setBootIntensity] = useState(
    durationSec > 0 ? INITIAL_BOOT_INTENSITY : 0,
  );
  const elapsedRef = useRef(0);

  useAnimationFrame((_, deltaMs) => {
    if (durationSec <= 0 || bootIntensity <= 0) return;

    elapsedRef.current += deltaMs / 1000;
    const progress = Math.min(1, elapsedRef.current / durationSec);
    // Cubic ease-out so noise drops off immediately after the initial flash
    const eased = 1 - Math.pow(1 - progress, 3);
    const next = Math.max(0, INITIAL_BOOT_INTENSITY * (1 - eased));

    setBootIntensity(next > 0.01 ? next : 0);
  });

  return bootIntensity;
}

function SignalNoiseCanvas({
  active,
  intensity,
}: {
  active: boolean;
  intensity: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId: number;
    const width = 256;
    const height = 144;
    canvas.width = width;
    canvas.height = height;

    const imageData = ctx.createImageData(width, height);
    const buffer32 = new Uint32Array(imageData.data.buffer);

    const renderNoise = () => {
      const len = buffer32.length;
      for (let i = 0; i < len; i++) {
        const v = (Math.random() * 255) | 0;
        buffer32[i] = (255 << 24) | (v << 16) | (v << 8) | v;
      }
      ctx.putImageData(imageData, 0, 0);
      animationFrameId = requestAnimationFrame(renderNoise);
    };

    renderNoise();

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, [active]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 h-full w-full object-cover mix-blend-screen"
      style={{
        opacity: 0.25 + intensity * 0.65,
        imageRendering: "pixelated",
      }}
    />
  );
}

function SignalScanlineGlitch({ intensity }: { intensity: number }) {
  return (
    <>
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            "repeating-linear-gradient(0deg, rgba(0,0,0,0.65) 0px, rgba(0,0,0,0.65) 1px, transparent 1px, transparent 3px)",
        }}
      />
      <motion.div
        animate={{
          y: ["-20%", "110%"],
          opacity: [0.2, 0.75, 0.3],
        }}
        transition={{
          repeat: Infinity,
          duration: Math.max(0.25, 1.2 - intensity * 0.8),
          ease: "linear",
        }}
        className="absolute inset-x-0 h-6 bg-white/15 backdrop-blur-[2px]"
      />
    </>
  );
}

function SignalStatusBanner({
  intensity,
  isAcquiring,
  isLost,
}: {
  intensity: number;
  isAcquiring: boolean;
  isLost: boolean;
}) {
  const heading = isLost
    ? "NO SIGNAL // LINK LOST"
    : isAcquiring
      ? "ACQUIRING UAV DATALINK..."
      : "RF INTERFERENCE DETECTED";

  const subline = isLost
    ? "REACQUIRING CARRIER..."
    : isAcquiring
      ? `SIGNAL LOCK ${Math.round((1 - intensity) * 100)}%`
      : `SIGNAL INTEGRITY ${Math.round((1 - intensity) * 100)}%`;

  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center font-mono">
      <motion.div
        animate={
          isLost
            ? { opacity: [1, 0.35, 1] }
            : { opacity: intensity > 0.22 ? 1 : 0 }
        }
        transition={{
          repeat: isLost ? Infinity : 0,
          duration: 0.8,
          ease: "easeInOut",
        }}
        className="flex flex-col items-center gap-1.5 border border-amber-500/70 bg-black/80 px-5 py-2.5 shadow-[0_0_24px_rgba(245,158,11,0.25)]"
      >
        <span className="text-xs font-bold tracking-[0.25em] text-amber-400 uppercase">
          {heading}
        </span>
        <span className="text-[10px] tracking-widest text-amber-200/75 uppercase">
          {subline}
        </span>
      </motion.div>
    </div>
  );
}

export function DroneRoamSignalLoss({
  jammingLevel,
  isJammed = false,
  acquisitionDurationSec = 0.95,
}: DroneRoamSignalLossProps) {
  const bootIntensity = useBootSignalRamp(acquisitionDurationSec);

  const externalIntensity =
    typeof jammingLevel === "number"
      ? Math.max(0, Math.min(1, jammingLevel))
      : isJammed
        ? 1
        : 0;

  const isAcquiring = bootIntensity > 0.02 && externalIntensity < 0.2;
  const intensity = Math.max(externalIntensity, bootIntensity);

  const isActive = intensity > 0.02;
  const isLost = intensity >= 0.85;

  return (
    <AnimatePresence>
      {isActive && (
        <motion.div
          key="drone-signal-loss"
          initial={{ opacity: isAcquiring ? 0.85 : 0 }}
          animate={{ opacity: intensity }}
          exit={{ opacity: 0 }}
          transition={{
            duration: isAcquiring
              ? 0.08
              : typeof jammingLevel === "number"
                ? 0.15
                : 1.4,
            ease: "easeInOut",
          }}
          className="pointer-events-none absolute inset-0 z-40 overflow-hidden select-none"
          aria-live="assertive"
        >
          <div
            className="absolute inset-0 bg-neutral-950 transition-opacity duration-200"
            style={{ opacity: Math.pow(intensity, 1.6) }}
          />
          <SignalNoiseCanvas active={isActive} intensity={intensity} />
          <SignalScanlineGlitch intensity={intensity} />
          <SignalStatusBanner
            intensity={intensity}
            isAcquiring={isAcquiring}
            isLost={isLost}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
