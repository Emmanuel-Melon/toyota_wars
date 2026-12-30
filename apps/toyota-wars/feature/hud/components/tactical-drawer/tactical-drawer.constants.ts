import {
  Check,
  Info,
  MessageSquare,
  ChevronsUp,
  Award,
  Crosshair,
  Shield,
  Radio,
  Wrench,
  Eye,
  Flame,
  type LucideIcon,
} from "lucide-react";
import type {
  TacticalAccentTone,
  TacticalActionIconKey,
  TacticalSectionGroup,
  TacticalTabId,
} from "./tactical-drawer.types";

export const TACTICAL_TABS: {
  id: TacticalTabId;
  label: string;
  Icon: LucideIcon;
}[] = [
  { id: "orders", label: "Orders & Actions", Icon: Check },
  { id: "intel", label: "Sector Intel", Icon: Info },
  { id: "comms", label: "Squad & Radio Comms", Icon: MessageSquare },
  { id: "upgrades", label: "Loadout & Upgrades", Icon: ChevronsUp },
  { id: "log", label: "Commendations & Log", Icon: Award },
];

export const ACTION_ICON_MAP: Record<TacticalActionIconKey, LucideIcon> = {
  target: Crosshair,
  cover: Shield,
  recon: Eye,
  repair: Wrench,
  suppression: Flame,
  radio: Radio,
};

export const TILE_STYLE_MAP: Record<TacticalAccentTone, string> = {
  crimson: "bg-[#6E1722] text-[#F4EAD2] border-[#4A0E16]",
  umber: "bg-[#7A4B2A] text-[#F4EAD2] border-[#52311A]",
  charcoal: "bg-[#23272A] text-[#F4EAD2] border-[#141719]",
  olive: "bg-[#7C6825] text-[#F4EAD2] border-[#524417]",
  teal: "bg-[#356370] text-[#F4EAD2] border-[#213F47]",
};

export const DEFAULT_SECTIONS_BY_TAB: Record<
  TacticalTabId,
  TacticalSectionGroup[]
> = {
  orders: [
    {
      id: "active-directives",
      title: "Tactical Orders",
      variant: "primary",
      rowTone: "gold",
      defaultExpanded: true,
      items: [
        {
          id: "order-mark-sector",
          label: "Mark Sector Objective",
          iconKey: "target",
          accent: "crimson",
        },
        {
          id: "order-hull-defilade",
          label: "Hold Defilade & Cover",
          iconKey: "cover",
          accent: "umber",
        },
        {
          id: "order-thermal-sweep",
          label: "Launch Recon Scan",
          iconKey: "recon",
          accent: "charcoal",
        },
        {
          id: "order-field-patch",
          label: "Field Weld & Patch",
          iconKey: "repair",
          accent: "olive",
        },
      ],
    },
    {
      id: "field-notifications",
      title: "Notifications",
      variant: "secondary",
      rowTone: "sand",
      defaultExpanded: true,
      items: [
        {
          id: "notif-corridor-clear",
          label: "Supply Corridor Stabilized",
          iconKey: "radio",
          accent: "teal",
        },
      ],
    },
  ],
  intel: [
    {
      id: "sector-recon",
      title: "Kordara Recon Reports",
      variant: "primary",
      rowTone: "gold",
      defaultExpanded: true,
      items: [
        {
          id: "intel-unid-scouts",
          label: "UNID Scouts Sighted East",
          iconKey: "recon",
          accent: "charcoal",
        },
        {
          id: "intel-kfc-flank",
          label: "4th Mechanized Flank Alert",
          iconKey: "target",
          accent: "crimson",
        },
      ],
    },
  ],
  comms: [
    {
      id: "crew-channels",
      title: "Iron Jackal Comms",
      variant: "primary",
      rowTone: "gold",
      defaultExpanded: true,
      items: [
        {
          id: "comm-rally-crew",
          label: "Rally Crew & Check Status",
          iconKey: "radio",
          accent: "teal",
        },
        {
          id: "comm-suppress-fire",
          label: "Order Suppressing Volley",
          iconKey: "suppression",
          accent: "crimson",
        },
      ],
    },
  ],
  upgrades: [
    {
      id: "vehicle-systems",
      title: "Crew & Vehicle Systems",
      variant: "primary",
      rowTone: "gold",
      defaultExpanded: true,
      items: [
        {
          id: "upg-armor-plating",
          label: "Reinforce Front Glacis",
          iconKey: "cover",
          accent: "umber",
        },
        {
          id: "upg-sensor-array",
          label: "Calibrate Optics & Drone",
          iconKey: "recon",
          accent: "charcoal",
        },
      ],
    },
  ],
  log: [
    {
      id: "mission-log",
      title: "Operations Log",
      variant: "secondary",
      rowTone: "sand",
      defaultExpanded: true,
      items: [
        {
          id: "log-rabak-depart",
          label: "Departed Rabak Crossing",
          iconKey: "radio",
          accent: "olive",
        },
      ],
    },
  ],
};
