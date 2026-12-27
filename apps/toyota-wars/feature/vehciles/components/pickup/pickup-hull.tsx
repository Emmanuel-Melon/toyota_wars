"use client";

import { StaticBatch, Vehicle } from "@toyota/models";
import type { VehiclePalette } from "@/lib/palettes";
import { PlayerDamageSmokeFx } from "@/feature/effects/components/vehicle-damage-smoke.fx";
import { PickupCab } from "./pickup-cab";
import { HoodPanel } from "../parts/hood-panel";
import { TankPart } from "../tank-part";

export function PickupHull({
  palette,
  health,
  maxHealth,
  showHealthBar = true,
  wrecked = false,
  seed,
}: {
  palette: VehiclePalette;
  health: number;
  maxHealth: number;
  showHealthBar?: boolean;
  wrecked?: boolean;
  seed: number;
}) {
  const materials = Vehicle.useVehicleMaterials(palette, wrecked, seed);

  return (
    <TankPart
      position={[0, Vehicle.PICKUP.baseY, 0]}
      health={health}
      maxHealth={maxHealth}
      barColor={palette.body}
      barPosition={[0, 1.95, 0]}
      showHealthBar={showHealthBar}
    >
      <StaticBatch batchKey={materials}>
        <PickupCab materials={materials} batch={false} />
        <Vehicle.PickupShell materials={materials} batch={false}>
          <Vehicle.PickupBed materials={materials} batch={false} />
        </Vehicle.PickupShell>
      </StaticBatch>
      <HoodPanel paintMat={materials.paint} />
      <PlayerDamageSmokeFx />
    </TankPart>
  );
}
