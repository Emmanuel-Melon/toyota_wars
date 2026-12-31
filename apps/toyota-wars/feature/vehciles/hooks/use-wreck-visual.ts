// apps/toyota-wars/feature/vehciles/hooks/use-wreck-visual.ts
import { useEffect, useState } from "react";

export type RecoilState = {
  pending: number;
  barrel: number;
  barrelIndex: number;
  shotCount: number;
};
export type RecoilRef = { current: RecoilState };
export const createRecoilState = (): RecoilState => ({
  pending: 0,
  barrel: 0,
  barrelIndex: 0,
  shotCount: 0,
});
export const kickRecoil = (ref: RecoilRef, strength = 1, barrelIndex = 0) => {
  ref.current.pending += strength;
  ref.current.barrelIndex = barrelIndex;
  ref.current.shotCount += 1;
};

export { hashUnitId } from "@/lib/vehicle-identity";

export const DESTRUCTION_DURATION = 1.8;
const CHAR_SWITCH_DELAY_SEC = 0.35;

export function useWreckVisual(
  destructionActive: boolean,
  duration = CHAR_SWITCH_DELAY_SEC,
): boolean {
  const [wrecked, setWrecked] = useState(false);

  useEffect(() => {
    if (!destructionActive) {
      setWrecked(false);
      return;
    }
    setWrecked(false);
    const timer = setTimeout(() => setWrecked(true), duration * 1000);
    return () => clearTimeout(timer);
  }, [destructionActive, duration]);

  return wrecked;
}
