// apps/toyota-wars/feature/effects/vehicle-destroyed-bridge.tsx
"use client";

import { useEffect } from "react";
import { useBattle } from "@/store/battle/battle-selectors";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import { useFx } from "@/store/fx/fx-selectors";

export function VehicleDestroyedFxBridge() {
  const events = useCombatStore((s) => s.events);
  const controlledUnitId = useCombatStore((s) => s.controlledUnitId);
  const { registry } = useBattle();
  const fx = useFx();

  useEffect(() => {
    const offUnit = events.on("unitDestroyed", (event) => {
      const unit = registry.get(event.unitId);
      if (!unit) return;
      fx.emit("vehicleDestroyed", {
        position: unit.position.clone(),
        unitId: event.unitId,
        team: event.victimTeam ?? "enemy",
        heading: unit.body.heading,
      });
    });
    const offPlayer = events.on("playerDestroyed", () => {
      const unit = registry.get(controlledUnitId);
      if (!unit) return;
      fx.emit("vehicleDestroyed", {
        position: unit.position.clone(),
        unitId: controlledUnitId,
        team: "ally",
        heading: unit.body.heading,
      });
    });

    return () => {
      offUnit();
      offPlayer();
    };
  }, [controlledUnitId, events, fx, registry]);

  return null;
}
