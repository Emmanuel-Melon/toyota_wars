// apps/toyota-wars/feature/camera/camera.types.ts
export type CameraMode = "chase" | "drone";

const CAMERA_MODE_ORDER: readonly CameraMode[] = ["chase", "drone"];

export function nextCameraMode(mode: CameraMode): CameraMode {
  const index = CAMERA_MODE_ORDER.indexOf(mode);
  return CAMERA_MODE_ORDER[(index + 1) % CAMERA_MODE_ORDER.length];
}

export function isDroneMode(mode: CameraMode): boolean {
  return mode === "drone";
}

export function isRoamMode(mode: CameraMode): boolean {
  return mode === "drone";
}

export type CameraPoseInput = {
  x: number;
  y: number;
  z: number;
  heading: number;
  visionPenalty: number;
  portrait?: boolean;
  yawOffset?: number;
  pitchOffset?: number;
};
