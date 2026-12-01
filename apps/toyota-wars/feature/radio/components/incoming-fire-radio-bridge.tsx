"use client";

import { useFxEvent } from "@/context/fx-context";
import { useCombatEvents } from "@/store/combat/combat-selectors";

export function IncomingFireRadioBridge() {
  const { events } = useCombatEvents();

  useFxEvent("whizz", () => {
    events.emit("takingFire", {});
  });

  return null;
}
