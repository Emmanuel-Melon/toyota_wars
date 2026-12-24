"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import type { FlowPhase } from "@/lib/mission-flow/mission-flow.types";

const VEIL_OPACITY = 0.78;
const VEIL_DURATION = 1.1;

function crossesCutsceneBoundary(from: FlowPhase, to: FlowPhase) {
  return (
    (from === "cutscene" && to === "gameplay") ||
    (from === "gameplay" && to === "cutscene")
  );
}

export function FlowTransitionVeil({ active }: { active: boolean }) {
  const { phase } = useMissionFlow();
  const reducedMotion = useReducedMotion();
  const [lastPhase, setLastPhase] = useState(phase);
  const [transitionKey, setTransitionKey] = useState(0);

  if (lastPhase !== phase) {
    setLastPhase(phase);
    if (active && crossesCutsceneBoundary(lastPhase, phase)) {
      setTransitionKey((key) => key + 1);
    }
  }

  if (reducedMotion || transitionKey === 0) return null;

  return (
    <motion.div
      key={transitionKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[35] bg-black"
      initial={{ opacity: VEIL_OPACITY }}
      animate={{ opacity: 0 }}
      transition={{ duration: VEIL_DURATION, ease: [0.22, 1, 0.36, 1] }}
    />
  );
}
