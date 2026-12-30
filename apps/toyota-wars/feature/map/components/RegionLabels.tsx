// apps/toyota-wars/feature/map/components/RegionLabels.tsx
import type { MapLocation } from "../types";

interface Props {
  regions: MapLocation[];
}

/** Region names are drawn in world units, so they scale with the map. */
export function RegionLabels({ regions }: Props) {
  return (
    <>
      {regions.map((r) => (
        <text
          key={r.id}
          x={r.mapCoords.x}
          y={r.mapCoords.y}
          textAnchor="middle"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontSize={38}
          letterSpacing={16}
          fill="rgba(60, 40, 18, 0.32)"
          pointerEvents="none"
        >
          {r.name.toUpperCase()}
        </text>
      ))}
    </>
  );
}
