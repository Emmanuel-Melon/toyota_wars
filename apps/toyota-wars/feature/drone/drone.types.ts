import { ComponentProps } from "react";
import { CameraMode } from "../camera/camera.types";
import { CommandButton } from "../combat/components/command-button";

export type DroneRoamState = {
  x: number;
  z: number;
  altitude: number;
  heading: number;
};

export type DroneRoamInput = {
  forward: number;
  strafe: number;
  lift: number;
};

export function isDroneMode(mode: CameraMode): boolean {
  return mode === "drone";
}

export function isRoamMode(mode: CameraMode): boolean {
  return mode === "drone";
}

export type CommandButtonProps = ComponentProps<typeof CommandButton>;

export interface CommandBarItem {
  id: string;
  label: string;
  shortcut?: string;
  active?: boolean;
  disabled?: boolean;
  ariaExpanded?: CommandButtonProps["aria-expanded"];
  onClick: () => void;
}
