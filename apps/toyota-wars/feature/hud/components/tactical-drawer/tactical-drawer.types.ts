export type TacticalTabId = "orders" | "intel" | "comms" | "upgrades" | "log";

export type TacticalActionIconKey =
  | "target"
  | "cover"
  | "recon"
  | "repair"
  | "suppression"
  | "radio";

export type TacticalAccentTone =
  | "crimson"
  | "umber"
  | "charcoal"
  | "olive"
  | "teal";

export interface TacticalActionItem {
  id: string;
  label: string;
  badgeCount?: number;
  iconKey: TacticalActionIconKey;
  accent: TacticalAccentTone;
  onTrigger?: () => void;
}

export interface TacticalSectionGroup {
  id: string;
  title: string;
  variant: "primary" | "secondary";
  rowTone?: "gold" | "sand";
  defaultExpanded?: boolean;
  items: TacticalActionItem[];
}