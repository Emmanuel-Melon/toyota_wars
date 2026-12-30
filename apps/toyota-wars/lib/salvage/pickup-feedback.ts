// apps/toyota-wars/lib/salvage/pickup-feedback.ts
import type { PickupType } from "./drop-director";

export interface PickupFeedbackEvent {
  readonly id: number;
  readonly type: PickupType;
  readonly label: string;
}

type Listener = (event: PickupFeedbackEvent) => void;

const listeners = new Set<Listener>();
let nextId = 1;

export function emitPickupFeedback(type: PickupType, label: string): void {
  const event: PickupFeedbackEvent = {
    id: nextId++,
    type,
    label,
  };
  for (const listener of listeners) {
    listener(event);
  }
}

export function subscribePickupFeedback(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
