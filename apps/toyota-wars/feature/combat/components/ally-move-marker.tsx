"use client";

import { useCombatTargeting } from "@/store/combat/combat-selectors";
import { MapMarker } from "./map-marker";

export function AllyMoveMarker() {
  const { allyMoveOrder } = useCombatTargeting();
  if (!allyMoveOrder) return null;
  return <MapMarker kind="move" point={allyMoveOrder.point} />;
}
