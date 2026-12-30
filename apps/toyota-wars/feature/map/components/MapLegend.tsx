// apps/toyota-wars/feature/map/components/MapLegend.tsx
import { INK } from "../theme";
import type { Faction } from "../types";
import { FloatingPanel } from "./FloatingPanel";

interface Props {
  factions: Faction[];
}

export function MapLegend({ factions }: Props) {
  if (factions.length === 0) return null;
  return (
    <FloatingPanel
      style={{
        right: 12,
        top: 12,
        padding: "8px 10px",
        background: "rgba(226, 211, 176, 0.94)",
        border: "1px solid rgba(43,32,18,.55)",
        color: INK,
        font: "13px/1.5 Georgia, serif",
      }}
    >
      {factions.map((f) => (
        <div
          key={f.id}
          style={{ display: "flex", alignItems: "center", gap: 8 }}
        >
          <span
            style={{
              width: 11,
              height: 11,
              background: f.color,
              border: `1px solid ${INK}`,
            }}
          />
          {f.name}
        </div>
      ))}
    </FloatingPanel>
  );
}
