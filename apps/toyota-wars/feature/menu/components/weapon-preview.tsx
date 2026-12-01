"use client";

import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useRef } from "react";
import { Weapons } from "@toyota/models";
import { VehicleStoreProvider } from "@/store/vehicle/vehicle-store-provider";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import {
  clearUnexpectedContextLoss,
  consumeContextLoss,
  expectContextLoss,
  markUnexpectedContextLoss,
  wasUnexpectedContextLoss,
} from "@/feature/debug/webgl-context-loss";
import { VehicleBody } from "@/feature/vehciles/components/vehicle-body";
import { PLAYER_PALETTE } from "@/lib/palettes";
import type { VehicleModel } from "@/lib/vehicles/vehicle.types";
import { WEAPONS } from "@toyota/combat";

function PreviewInvalidator({ modelId }: { modelId: string }) {
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    invalidate();
  }, [invalidate, modelId]);

  return null;
}

export function VehiclePreview({ model }: { model: VehicleModel }) {
  const weapon = WEAPONS[model.weapon];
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
      <PreviewInvalidator modelId={model.id} />
      <ambientLight intensity={1.4} />
      <directionalLight position={[3, 5, 4]} intensity={2.1} />
      <directionalLight
        position={[-3, 2, -4]}
        intensity={0.7}
        color="#9db5c8"
      />
      <VehicleStoreProvider
        value={{
          unitId: model.id,
          team: "ally",
          palette: PLAYER_PALETTE,
          model: model.id,
          platform: model.platform,
          weapon,
          health: 1,
          maxHealth: 1,
          wrecked: false,
        }}
      >
        <group rotation={[0, -0.45, 0]}>
          <VehicleBody
            model={model.id}
            palette={PLAYER_PALETTE}
            health={1}
            maxHealth={1}
            showHealthBar={false}
            seed={0.35}
          />
          <group position={model.frame.mountPosition}>
            <mesh position={[0, 0.4, 0]}>
              <cylinderGeometry args={[0.16, 0.2, 0.8, 12]} />
              <meshStandardMaterial color={PLAYER_PALETTE.accent} />
            </mesh>
            <group position={[0, 0.85, 0]}>
              <Weapons.WeaponMount
                kind={weapon.visual.mount}
                palette={PLAYER_PALETTE}
              />
            </group>
          </group>
        </group>
      </VehicleStoreProvider>
    </Canvas>
  );
}
