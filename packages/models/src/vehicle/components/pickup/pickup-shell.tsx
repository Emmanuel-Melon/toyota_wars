// packages/models/src/vehicle/components/pickup/pickup-shell.tsx
"use client";

import { useEffect, useMemo } from "react";
import type { PickupShellProps } from "../../types";
import { createFlareGeometry } from "../../geometry/pickup";
import { getPickupDetailMaterials } from "./pickup-detail-materials";
import { StaticBatch } from "../../../static-batch";
import { PICKUP_SHELL_FRONT } from "./pickup.config";
import { AxlesAndSuspension } from "./shell/axles-and-suspension";
import { BullBar } from "./shell/bull-bar";
import { ChassisAndTank } from "./shell/chassis-and-tank";
import { DrivetrainAndExhaust } from "./shell/drivetrain-and-exhaust";
import { FrontFascia } from "./shell/front-fascia";
import { WheelArchFlares } from "./shell/wheel-arch-flares";

export function PickupShell({
  materials,
  children,
  batch = true,
}: PickupShellProps) {
  const d = getPickupDetailMaterials();
  const flare = useMemo(createFlareGeometry, []);
  useEffect(() => () => flare.dispose(), [flare]);

  const content = (
    <>
      <FrontFascia materials={materials} d={d} />
      {PICKUP_SHELL_FRONT.bullBar && (
        <BullBar darkMat={materials.dark} steelMat={d.steel} />
      )}
      <WheelArchFlares flare={flare} darkMat={materials.dark} />

      {children}

      <ChassisAndTank materials={materials} d={d} />
      <AxlesAndSuspension materials={materials} d={d} />
      <DrivetrainAndExhaust darkMat={materials.dark} exhaustMat={d.exhaust} />
    </>
  );

  return batch ? <StaticBatch batchKey={materials}>{content}</StaticBatch> : content;
}
