import {
  Crosshair,
  Wrench,
  Radar,
  ShieldAlert,
  type LucideIcon,
} from "lucide-react";

export const BANNER_CLIP_PATH =
  "polygon(0% 0%, 100% 0%, 100% 82%, 50% 100%, 0% 82%)";

export const SPECIALTY_ICON_MAP: Record<string, LucideIcon> = {
  "Command & Support": Crosshair,
  "Heavy Ordnance & Field Repair": Wrench,
  "Detection & Electronic Recon": Radar,
  "Suppression & Sustainment": ShieldAlert,
};
