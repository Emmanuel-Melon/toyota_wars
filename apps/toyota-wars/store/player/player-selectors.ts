"use client";

import { useShallow } from "zustand/react/shallow";
import { usePlayerStore } from "./player-store-provider";

export function usePlayerBody() {
  return usePlayerStore((state) => state.playerBody);
}

export function usePlayerIdentity() {
  return usePlayerStore(
    useShallow((state) => ({
      controlledUnitId: state.controlledUnitId,
      playerMaxHealth: state.playerMaxHealth,
      playerLoadout: state.playerLoadout,
      playerWeapon: state.playerWeapon,
      playerVehicle: state.playerVehicle,
      playerModel: state.playerModel,
    })),
  );
}

export function usePlayerVitals() {
  return usePlayerStore(
    useShallow((state) => ({
      playerHealth: state.playerHealth,
      playerPartHealth: state.playerPartHealth,
      playerMaxHealth: state.playerMaxHealth,
      destroyed: state.destroyed,
    })),
  );
}

export function usePlayerDamage() {
  return usePlayerStore(
    useShallow((state) => ({
      playerPartHealth: state.playerPartHealth,
      playerDamageEffects: state.playerDamageEffects,
    })),
  );
}

export function usePlayerGates() {
  return usePlayerStore(
    useShallow((state) => ({
      paused: state.paused,
      playerControlsLocked: state.playerControlsLocked,
      vehicleHalted: state.vehicleHalted,
      destroyed: state.destroyed,
    })),
  );
}

export function usePlayerAim() {
  return usePlayerStore(
    useShallow((state) => ({
      aimMode: state.aimMode,
      setAimMode: state.setAimMode,
      getCurrentTargetId: state.getCurrentTargetId,
    })),
  );
}

export function usePlayerActions() {
  return usePlayerStore(
    useShallow((state) => ({
      possessVehicle: state.possessVehicle,
      transferUnitAmmo: state.transferUnitAmmo,
      spendAmmo: state.spendAmmo,
      refillAmmo: state.refillAmmo,
      startReload: state.startReload,
      designateFireFromAim: state.designateFireFromAim,
      setAimMode: state.setAimMode,
      getCurrentTargetId: state.getCurrentTargetId,
    })),
  );
}

export function usePlayerWeaponStatus() {
  return usePlayerStore(
    useShallow((state) => ({
      reloading: state.reloading,
      reloadRemaining: state.reloadRemaining,
      heat: state.heat,
      overheated: state.overheated,
    })),
  );
}

export function usePlayerReloading(): boolean {
  return usePlayerStore((state) => state.reloading);
}

export function usePlayerOverheated(): boolean {
  return usePlayerStore((state) => state.overheated);
}

export function usePlayerFrameRefs() {
  return usePlayerStore(
    useShallow((state) => ({
      playerBody: state.playerBody,
      playerCommand: state.playerCommand,
      playerMotion: state.playerMotion,
      aimRef: state.aimRef,
      aimTargetRef: state.aimTargetRef,
      playerAimController: state.playerAimController,
      celebrationRef: state.celebrationRef,
      recoilRef: state.recoilRef,
      muzzleRef: state.muzzleRef,
      aimAlignedRef: state.aimAlignedRef,
      firingRef: state.firingRef,
      playerAmmo: state.playerAmmo,
    })),
  );
}
