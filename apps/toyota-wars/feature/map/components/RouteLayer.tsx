// apps/toyota-wars/feature/map/components/RouteLayer.tsx
import { INK } from "../theme";
import type { MapLocation, MissionLocation } from "../types";

interface Props {
  /** Missions that have a destination and whose endpoints are both visible. */
  routes: MissionLocation[];
  byId: Map<string, MapLocation>;
  /** 1 / zoom, so arrowheads keep a constant size on screen. */
  scale: number;
  activeMissionId?: string;
}

export function RouteLayer({ routes, byId, scale, activeMissionId }: Props) {
  return (
    <>
      {routes.map((m) => {
        const from = byId.get(m.locationId);
        const to = m.destinationLocationId
          ? byId.get(m.destinationLocationId)
          : undefined;
        if (!from || !to) return null;

        const a = from.mapCoords;
        const b = to.mapCoords;
        const angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;

        return (
          <g key={m.missionId} pointerEvents="none">
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={INK}
              strokeOpacity={m.missionId === activeMissionId ? 0.85 : 0.45}
              strokeWidth={1.6}
              strokeDasharray="7 5"
              vectorEffect="non-scaling-stroke"
            />
            <g
              transform={`translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2}) scale(${scale}) rotate(${angle})`}
            >
              <polygon points="-6,-5 7,0 -6,5" fill={INK} fillOpacity={0.7} />
            </g>
          </g>
        );
      })}
    </>
  );
}
