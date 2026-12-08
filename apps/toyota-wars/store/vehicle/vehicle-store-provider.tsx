// apps/toyota-wars/store/vehicle/vehicle-store-provider.tsx
"use client";

import { useEffect, type ReactNode } from "react";
import { createScopedStoreBinding } from "../scoped-store-provider";
import {
  createVehicleStore,
  type VehicleState,
  type VehicleStoreState,
} from "./vehicle-store";

const vehicleStoreBinding =
  createScopedStoreBinding<VehicleStoreState>("Vehicle");

function VehicleStateSync({ value }: { value: VehicleState }) {
  const storeApi = vehicleStoreBinding.useStoreApi();

  useEffect(() => {
    storeApi.getState().syncVehicleState(value);
  }, [storeApi, value]);

  return null;
}

export function VehicleStoreProvider({
  value,
  children,
}: {
  value: VehicleState;
  children: ReactNode;
}) {
  return (
    <vehicleStoreBinding.ScopedStoreProvider
      createStoreFn={() => createVehicleStore(value)}
    >
      <VehicleStateSync value={value} />
      {children}
    </vehicleStoreBinding.ScopedStoreProvider>
  );
}

export const useVehicleStore = vehicleStoreBinding.useSelector;
export const useVehicleShallow = vehicleStoreBinding.useShallowSelector;
export const useVehicleStoreApi = vehicleStoreBinding.useStoreApi;
