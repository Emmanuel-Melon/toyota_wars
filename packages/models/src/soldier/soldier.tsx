// soldier/soldier.tsx
import { useMemo, type ComponentProps } from "react";
import { StaticBatch } from "../static-batch";
import { SoldierArms } from "./parts/arms";
import { SoldierHead } from "./parts/head";
import { SoldierLegs } from "./parts/legs";
import { SoldierTorso } from "./parts/torso";
import { resolveSoldierPalette } from "./soldier.palette";
import { useSoldierAssets } from "./soldier.assets";
import {
  DEFAULT_LOADOUT,
  type SoldierLoadout,
  type SoldierPalette,
  type SoldierPose,
} from "./soldier.types";

export type SoldierProps = Omit<ComponentProps<"group">, "ref"> & {
  pose: SoldierPose;
  palette?: SoldierPalette;
  loadout?: Partial<SoldierLoadout>;
  staticPose?: boolean;
};

export function Soldier({
  pose,
  palette,
  loadout,
  staticPose = false,
  ...groupProps
}: SoldierProps) {
  const assets = useSoldierAssets(resolveSoldierPalette(palette));
  const gear: SoldierLoadout = { ...DEFAULT_LOADOUT, ...loadout };
  const batchKey = useMemo(
    () =>
      staticPose
        ? { assets, vest: gear.vest, radio: gear.radio, pose }
        : { assets, vest: gear.vest, radio: gear.radio },
    [assets, gear.vest, gear.radio, pose, staticPose],
  );

  return (
    <group {...groupProps}>
      {staticPose ? (
        <StaticBatch batchKey={batchKey}>
          <SoldierLegs pose={pose} assets={assets} />
          <SoldierTorso assets={assets} loadout={gear} />
          <SoldierHead assets={assets} />
          <SoldierArms pose={pose} assets={assets} />
        </StaticBatch>
      ) : (
        <>
          <SoldierLegs pose={pose} assets={assets} />
          <StaticBatch batchKey={batchKey}>
            <SoldierTorso assets={assets} loadout={gear} />
            <SoldierHead assets={assets} />
          </StaticBatch>
          <SoldierArms pose={pose} assets={assets} />
        </>
      )}
    </group>
  );
}
