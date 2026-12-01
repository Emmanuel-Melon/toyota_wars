"use client";

import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { useGameFrame } from "@/render-loop";

/** Steps the canonical player body after input has been captured. */
export function PlayerController() {
  const playerApi = usePlayerStoreApi();
  useGameFrame((_, delta) => {
    const {
      playerBody: body,
      playerCommand: command,
      vehicleHalted,
    } = playerApi.getState();
    if (vehicleHalted) {
      command.current.throttle = 0;
      command.current.steer = 0;
      command.current.desiredHeading = null;
      return;
    }
    body.step(command.current, delta);
  }, "playerSim");

  return null;
}
