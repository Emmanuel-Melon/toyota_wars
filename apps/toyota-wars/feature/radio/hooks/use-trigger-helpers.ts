// apps/toyota-wars/feature/radio/hooks/use-trigger-helpers.ts
import { useEffect, useRef } from "react";

export function useLatestRef<T>(value: T) {
  const ref = useRef(value);
  ref.current = value;
  return ref;
}

export function useRoundReset(round: number, onReset: () => void) {
  const onResetRef = useRef(onReset);
  onResetRef.current = onReset;

  useEffect(() => {
    onResetRef.current();
  }, [round]);
}

/**
 * Fires `onEnter` once on the `false -> true` transition while `active` is true,
 * and allows re-arming when `condition` becomes false or `resetKey` changes.
 */
export function useRisingEdge(params: {
  active: boolean;
  resetKey: unknown;
  condition: boolean;
  onEnter: () => void;
}) {
  const { active, resetKey, condition, onEnter } = params;
  const armedRef = useRef(false);
  const lastResetKeyRef = useRef(resetKey);
  const onEnterRef = useRef(onEnter);
  onEnterRef.current = onEnter;

  useEffect(() => {
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      armedRef.current = false;
    }
    if (!active) return;

    if (condition && !armedRef.current) {
      armedRef.current = true;
      onEnterRef.current();
    } else if (!condition) {
      armedRef.current = false;
    }
  }, [active, resetKey, condition]);
}

/**
 * Fires `onIncrease` whenever `value` rises by at least `minDelta` (default > 0)
 * while `active` is true. Resets baseline whenever `resetKey` changes or `active`
 * becomes false so round restarts don't trigger false pickups.
 */
export function useValueIncrease(params: {
  active: boolean;
  resetKey: unknown;
  value: number;
  minDelta?: number;
  onIncrease: (delta: number, nextValue: number) => void;
}) {
  const { active, resetKey, value, minDelta = 0, onIncrease } = params;
  const prevValueRef = useRef<number | null>(null);
  const lastResetKeyRef = useRef(resetKey);
  const onIncreaseRef = useRef(onIncrease);
  onIncreaseRef.current = onIncrease;

  useEffect(() => {
    if (lastResetKeyRef.current !== resetKey) {
      lastResetKeyRef.current = resetKey;
      prevValueRef.current = null;
    }

    if (!active) {
      prevValueRef.current = null;
      return;
    }

    const prev = prevValueRef.current;
    prevValueRef.current = value;

    if (prev !== null) {
      const delta = value - prev;
      if (delta > 0 && delta >= minDelta) {
        onIncreaseRef.current(delta, value);
      }
    }
  }, [active, resetKey, value, minDelta]);
}
