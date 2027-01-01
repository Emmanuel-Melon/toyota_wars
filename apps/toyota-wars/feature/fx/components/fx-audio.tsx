// components/plains/three/fx/fx-audio.tsx
"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { useGameFrame } from "@/render-loop";
import * as THREE from "three";
import { ProceduralGunshot } from "@/lib/audio/audio.gunshot";
import { ProceduralAudio } from "@/lib/audio/audio.procedural";
import {
  getSharedAudioListener,
  installAudioUnlock,
  updateAudioListener,
} from "@/lib/audio/audio.context";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useRoamActive } from "@/store/camera-mode/camera-mode-selectors";

const listenerForward = new THREE.Vector3();

export function FxAudio() {
  const playerStoreApi = usePlayerStoreApi();
  const camera = useThree((state) => state.camera);
  const roamActive = useRoamActive();

  useEffect(() => {
    const offUnlock = installAudioUnlock();
    const listener = getSharedAudioListener();
    if (listener && listener.parent !== camera) {
      camera.add(listener);
    }

    ProceduralGunshot.preloadAll();
    return () => {
      offUnlock();
      if (listener && listener.parent === camera) {
        camera.remove(listener);
      }
      ProceduralAudio.stopVehicleAudio();
      ProceduralAudio.stopWindLoop();
      ProceduralAudio.stopAllVehicleLoops();
    };
  }, [camera]);

  useGameFrame(() => {
    camera.getWorldDirection(listenerForward);
    updateAudioListener(camera.position, listenerForward);

    const { playerBody, speedSenseRef, paused, destroyed, vehicleHalted } =
      playerStoreApi.getState();
    if (paused || destroyed || vehicleHalted || roamActive) {
      ProceduralAudio.stopVehicleAudio();
      ProceduralAudio.stopWindLoop();
      return;
    }

    ProceduralAudio.updateWindLoop(speedSenseRef.current.windFactor);

    const speed = Math.abs(playerBody.speed);
    if (speed <= 0.5) {
      ProceduralAudio.stopVehicleAudio();
      return;
    }

    ProceduralAudio.startVehicleAudio();
    ProceduralAudio.setVehicleAudioSpeed(speed);
  }, "camera");

  useFxEvent("shot", (e) => {
    const volumeScale =
      e.fireRole === "suppression" ? 1.38 : e.fireRole === "primary" ? 1.15 : 1;
    ProceduralGunshot.play(e.weapon, e.origin, volumeScale);
  });
  useFxEvent("telegraph", (e) => {
    ProceduralAudio.playAttackTelegraph(e.origin);
  });
  useFxEvent("arrivalCue", (e) => {
    ProceduralAudio.playDistantArrivalRumble(e.position);
  });
  useFxEvent("explosion", (e) => {
    if (e.weapon === "type63") {
      ProceduralAudio.playRocketExplosion(e.position);
    } else {
      ProceduralAudio.playExplosion(e.position);
    }
  });
  useFxEvent("vehicleDestroyed", (e) =>
    ProceduralAudio.playVehicleExplosion(e.position),
  );
  useFxEvent("impact", ({ part, point }) => {
    if (part !== "ground" && part !== "rock") {
      ProceduralAudio.playBulletImpact(point);
    }
  });
  useFxEvent("whizz", ({ point }) => {
    ProceduralAudio.playBulletWhizz(point);
  });
  useFxEvent("obstacleHit", ({ point }) =>
    ProceduralAudio.playRockImpact(point),
  );
  return null;
}
