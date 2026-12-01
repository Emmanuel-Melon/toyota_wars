// components/plains/three/fx/fx-audio.tsx
"use client";

import { useEffect } from "react";
import { useFrame } from "@react-three/fiber";
import { ProceduralGunshot } from "@/lib/audio/audio.gunshot";
import { ProceduralAudio } from "@/lib/audio/audio.procedural";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { useFxEvent } from "@/store/fx/fx-selectors";

export function FxAudio() {
  const playerStoreApi = usePlayerStoreApi();

  useEffect(() => {
    ProceduralGunshot.preloadAll();
    return () => ProceduralAudio.stopVehicleAudio();
  }, []);

  useFrame(() => {
    const { playerBody, paused, destroyed, vehicleHalted } =
      playerStoreApi.getState();
    if (paused || destroyed || vehicleHalted) {
      ProceduralAudio.stopVehicleAudio();
      return;
    }

    const speed = Math.abs(playerBody.speed);
    if (speed <= 0.5) {
      ProceduralAudio.stopVehicleAudio();
      return;
    }

    ProceduralAudio.startVehicleAudio();
    ProceduralAudio.setVehicleAudioSpeed(speed);
  });

  useFxEvent("shot", (e) => {
    ProceduralGunshot.play(e.weapon);
  });
  useFxEvent("explosion", () => ProceduralAudio.playExplosion());
  useFxEvent("vehicleDestroyed", () => ProceduralAudio.playVehicleExplosion());
  useFxEvent("impact", ({ part }) => {
    if (part !== "ground" && part !== "rock") {
      ProceduralAudio.playBulletImpact();
    }
  });
  useFxEvent("whizz", ({ point }) => {
    const { playerBody } = playerStoreApi.getState();
    ProceduralAudio.playBulletWhizz((point.x - playerBody.position.x) / 8);
  });
  useFxEvent("obstacleHit", () => ProceduralAudio.playRockImpact());
  return null;
}
