// apps/toyota-wars/feature/radio/components/radio-bridge.tsx
"use client";

import {
  useRadioBridge,
  type UseRadioBridgeParams,
} from "../hooks/use-radio-bridge";

type Props = UseRadioBridgeParams;

export function RadioBridge(props: Props) {
  useRadioBridge(props);
  return null;
}
