"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Group } from "three";
import { Vehicle } from "@toyota/models";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { VEHICLE_MODELS } from "@/lib/vehicles/vehicle.config";
import { RIDE_HEIGHT } from "@/lib/vehicles/ride-height";
import {
  ALLY_PALETTES,
  ENEMY_PALETTES,
  type VehiclePalette,
} from "@/lib/palettes";
import type { FlowActorAnchor } from "@/lib/mission-flow/mission-flow.types";
import { useGameFrame } from "@/render-loop";
import {
  useMissionFlow,
  useMissionFlowRunner,
} from "../../mission-flow/mission-flow.context";
import type { MissionFlowRunner } from "../../mission-flow/mission-flow.store";
import type { FlowCutsceneActor } from "@/lib/cutscenes/cutscene.types";
import {
  GLB_LANDCRUISER_CHASSIS_URL,
  glbScaleForModel,
  glbWeaponUrlFor,
} from "@/feature/vehciles/components/glb-vehicle";
import { anchorXZ } from "./cutscene-soldiers";

function paletteFor(actor: FlowCutsceneActor): VehiclePalette {
  return (
    actor.vehicle?.palette ??
    (actor.palette === "ally" ? ALLY_PALETTES.tan : ENEMY_PALETTES.slate)
  );
}

function vehiclePoint(
  anchor: FlowActorAnchor,
  spawn: readonly [number, number],
  heading: number,
  terrain: {
    getVehicleHeight: (x: number, z: number) => number;
  },
): [number, number, number] {
  const [x, z] = anchorXZ(anchor, spawn, heading);
  return [x, terrain.getVehicleHeight(x, z), z];
}

function CutsceneVehicleModel({
  actor,
  spec,
  wheelAngleRef,
}: {
  actor: FlowCutsceneActor;
  spec: NonNullable<FlowCutsceneActor["vehicle"]>;
  wheelAngleRef: React.RefObject<number>;
}) {
  const palette = paletteFor(actor);
  const weaponId = VEHICLE_MODELS[spec.model].weapon;
  const weaponUrl = glbWeaponUrlFor(weaponId);
  const scale = glbScaleForModel(spec.model);

  const [chassis, setChassis] = useState<Vehicle.MergedVehicleChassis | null>(
    null,
  );
  const [weaponRig, setWeaponRig] = useState<Vehicle.MergedWeaponRig | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    Vehicle.loadMergedVehicleChassis(GLB_LANDCRUISER_CHASSIS_URL)
      .then((loaded) => {
        if (active) setChassis(loaded);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!weaponUrl) {
      setWeaponRig(null);
      return;
    }
    let active = true;
    Vehicle.loadMergedWeaponRig(weaponUrl)
      .then((loaded) => {
        if (active) setWeaponRig(loaded);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [weaponUrl]);

  const rig = useMemo(() => {
    if (!chassis || (weaponUrl && !weaponRig)) return null;
    return Vehicle.instantiateMergedVehicle(chassis, weaponRig, palette, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chassis, weaponRig, weaponUrl]);

  useEffect(() => {
    rig?.applyPalette(palette, false);
  }, [palette, rig]);

  useGameFrame(() => {
    if (!rig) return;
    const angle = wheelAngleRef.current;
    for (let i = 0; i < rig.wheels.length; i += 1) {
      rig.wheels[i].spinGroup.rotation.x = angle;
    }
  }, "presentation");

  if (!rig) return null;

  return (
    <group position={[0, -RIDE_HEIGHT, 0]} scale={scale}>
      <primitive object={rig.wheelsRoot} />
      <primitive object={rig.bodyGroup} />
    </group>
  );
}

type CutsceneVehicleProps = {
  actor: FlowCutsceneActor;
  from: [number, number, number];
  to: [number, number, number];
  durationMs: number;
  stepId: string;
  runner: MissionFlowRunner;
};

function ParkedVehicle({
  actor,
  from,
  to,
  durationMs,
  stepId,
  runner,
}: CutsceneVehicleProps) {
  const groupRef = useRef<Group>(null);
  const wheelAngleRef = useRef(0);
  const deltaX = to[0] - from[0];
  const deltaY = to[1] - from[1];
  const deltaZ = to[2] - from[2];
  const travel = Math.hypot(deltaX, deltaZ);
  const heading =
    actor.heading ?? (travel > 0.001 ? Math.atan2(deltaX, deltaZ) : 0);

  useGameFrame(() => {
    const runtime = runner.getRuntime();
    const progress =
      runtime.stepId === stepId && durationMs > 0
        ? Math.min(Math.max(runtime.elapsedMs / durationMs, 0), 1)
        : 1;
    const group = groupRef.current;
    if (group) {
      group.position.set(
        from[0] + deltaX * progress,
        from[1] + deltaY * progress,
        from[2] + deltaZ * progress,
      );
      group.rotation.y = heading;
    }
    if (travel > 0.001) {
      wheelAngleRef.current = (travel * progress) / (0.395 * 1.15);
    }
  }, "presentation");

  return (
    <group ref={groupRef} position={from} rotation={[0, heading, 0]}>
      {actor.vehicle && (
        <CutsceneVehicleModel
          actor={actor}
          spec={actor.vehicle}
          wheelAngleRef={wheelAngleRef}
        />
      )}
    </group>
  );
}

export function CutsceneVehicles() {
  const flow = useMissionFlow();
  const runner = useMissionFlowRunner();
  const arena = useArenaRuntime();
  const step = runner.getCurrentStep();
  const actors = useMemo(
    () =>
      flow.phase === "cutscene" && step?.type === "cutscene"
        ? (step.actors ?? []).filter((actor) => actor.vehicle)
        : [],
    [flow.phase, step],
  );

  const durationMs = step && step.type !== "task" ? step.durationMs : 0;
  return (
    <>
      {actors.map((actor) => (
        <ParkedVehicle
          key={actor.id}
          actor={actor}
          from={vehiclePoint(
            actor.from,
            arena.playerSpawn,
            arena.playerHeading,
            arena.terrain,
          )}
          to={vehiclePoint(
            actor.to,
            arena.playerSpawn,
            arena.playerHeading,
            arena.terrain,
          )}
          durationMs={durationMs}
          stepId={step?.id ?? ""}
          runner={runner}
        />
      ))}
    </>
  );
}
