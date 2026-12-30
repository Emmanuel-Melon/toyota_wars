"use client";

import { useCombatTargeting } from "@/store/combat/combat-selectors";
import { ALLY_ATTACK_MODE } from "@/lib/squad/squad.types";
import { MapMarker } from "./map-marker";

export function FireDesignationMarker() {
  const { fireDesignation, attackOrder } = useCombatTargeting();
  const focusTargetId =
    attackOrder?.mode === ALLY_ATTACK_MODE.FOCUS
      ? attackOrder.targetId
      : undefined;
  const attackPoint = attackOrder?.point;
  const point = fireDesignation?.point ?? attackPoint ?? null;
  const targetId = fireDesignation?.targetId ?? focusTargetId ?? null;
  if (!point && !targetId) return null;
  return <MapMarker kind="target" point={point} targetId={targetId} />;
}
