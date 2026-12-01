import { Vehicle } from "@toyota/models";
import { isPartDestroyed } from "@toyota/combat";
import { useVehicleDamage } from "@/store/vehicle/vehicle-selectors";
import { useWheelSpin } from "./use-wheel-spin";
import type { WheelProps } from "./types";

export function Wheel({ part, steers, motionRef }: WheelProps) {
  const { partHealth, maxHealth, wrecked } = useVehicleDamage();
  const detached = isPartDestroyed(partHealth?.[part], part, maxHealth);

  const { steerRef, spinRef } = useWheelSpin({
    steers,
    motionRef,
    detached,
    wrecked,
  });

  const side = part.endsWith("L") ? 1 : -1;

  return (
    <Vehicle.WheelVisual
      side={side}
      steerRef={steerRef}
      spinRef={spinRef}
      showSuspension={!detached}
    />
  );
}
