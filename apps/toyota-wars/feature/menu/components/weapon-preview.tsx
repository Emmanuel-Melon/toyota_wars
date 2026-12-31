"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Vehicle } from "@toyota/models";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import {
  clearUnexpectedContextLoss,
  consumeContextLoss,
  expectContextLoss,
  markUnexpectedContextLoss,
  wasUnexpectedContextLoss,
} from "@/feature/debug/webgl-context-loss";
import {
  GLB_LANDCRUISER_CHASSIS_URL,
  glbScaleForModel,
  glbWeaponUrlFor,
} from "@/feature/vehciles/components/glb-vehicle";
import { PLAYER_PALETTE } from "@/lib/palettes";
import { RIDE_HEIGHT } from "@/lib/vehicles/ride-height";
import type { VehicleModel } from "@/lib/vehicles/vehicle.types";

function PreviewVehicleGlb({ model }: { model: VehicleModel }) {
  const invalidate = useThree((state) => state.invalidate);
  const weaponUrl = glbWeaponUrlFor(model.weapon);
  const scale = glbScaleForModel(model.id);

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
    return Vehicle.instantiateMergedVehicle(
      chassis,
      weaponRig,
      PLAYER_PALETTE,
      false,
    );
  }, [chassis, weaponRig, weaponUrl]);

  useEffect(() => {
    invalidate();
  }, [invalidate, model.id, rig]);

  if (!rig) return null;

  return (
    <group rotation={[0, -0.45, 0]} position={[0, -RIDE_HEIGHT, 0]} scale={scale}>
      <primitive object={rig.wheelsRoot} />
      <primitive object={rig.bodyGroup} />
    </group>
  );
}

export function VehiclePreview({ model }: { model: VehicleModel }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useLayoutEffect(
    () => () => {
      expectContextLoss(canvasRef.current, "preview-unmount");
    },
    [],
  );

  return (
    <Canvas
      ref={canvasRef}
      dpr={[1, 1.5]}
      camera={{ position: [6, 3.5, 7], fov: 34 }}
      frameloop="demand"
      gl={{ alpha: true, antialias: true, powerPreference: "high-performance" }}
      style={{ background: "transparent" }}
      onCreated={({ gl }) => {
        const canvas = gl.domElement;
        canvasRef.current = canvas;

        const onLost = (event: Event) => {
          event.preventDefault();
          const expectedReason = consumeContextLoss(canvas);
          if (expectedReason !== null) {
            perfMetrics.recordEvent(
              `preview.gl.contextLost.expected:${expectedReason}`,
            );
            return;
          }
          markUnexpectedContextLoss(canvas);
          perfMetrics.recordEvent("preview.gl.contextLost.unexpected");
          console.error(
            "[toyota-wars] Unexpected preview WebGL context lost",
            event,
          );
        };
        const onRestored = () => {
          perfMetrics.recordEvent("preview.gl.contextRestored");
          if (wasUnexpectedContextLoss(canvas)) {
            console.warn("[toyota-wars] Preview WebGL context restored");
            clearUnexpectedContextLoss(canvas);
          }
        };

        canvas.addEventListener("webglcontextlost", onLost, false);
        canvas.addEventListener("webglcontextrestored", onRestored, false);
      }}
    >
      <ambientLight intensity={1.4} />
      <directionalLight position={[3, 5, 4]} intensity={2.1} />
      <directionalLight
        position={[-3, 2, -4]}
        intensity={0.7}
        color="#9db5c8"
      />
      <PreviewVehicleGlb model={model} />
    </Canvas>
  );
}
