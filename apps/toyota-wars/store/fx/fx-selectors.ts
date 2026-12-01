// apps/toyota-wars/store/fx-selectors.ts
"use client";

import { useEffect, useRef } from "react";
import type { FxBus, FxEventMap } from "@/lib/fx/fx.bus";
import { useFxStore } from "./fx-store-provider";

export function useFx(): FxBus {
  return useFxStore((s) => s.bus);
}

export function useEmitFx() {
  return useFxStore((s) => s.emitFx);
}

/** Subscribe for the component's lifetime; the handler may close over fresh props. */
export function useFxEvent<K extends keyof FxEventMap>(
  type: K,
  handler: (event: FxEventMap[K]) => void,
) {
  const bus = useFx();
  const latest = useRef(handler);
  latest.current = handler;

  useEffect(() => bus.on(type, (event) => latest.current(event)), [bus, type]);
}
