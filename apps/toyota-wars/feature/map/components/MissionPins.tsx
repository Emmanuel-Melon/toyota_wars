// apps/toyota-wars/feature/map/components/MissionPins.tsx
import type { MissionIndex } from "../missionindex";
import { INK, PAPER_HALO, SELECT } from "../theme";
import type { MapLocation } from "../types";

interface Props {
  /** Visible, non-region locations. Pins are drawn only for those with missions. */
  locations: MapLocation[];
  missionIndex: MissionIndex;
  /** 1 / zoom, so pins keep a constant size on screen. */
  scale: number;
  activeMissionId?: string;
}

export function MissionPins({
  locations,
  missionIndex,
  scale,
  activeMissionId,
}: Props) {
  return (
    <>
      {locations.map((loc) => {
        const here = missionIndex.get(loc.id);
        if (!here) return null;
        return (
          <g
            key={loc.id}
            transform={`translate(${loc.mapCoords.x} ${loc.mapCoords.y}) scale(${scale})`}
            pointerEvents="none"
          >
            {here.map(({ mission, n }, i) => {
              const active = mission.missionId === activeMissionId;
              return (
                <g
                  key={mission.missionId}
                  transform={`translate(${16 + i * 20} -18)`}
                >
                  <title>{mission.missionName}</title>
                  {active && (
                    <circle
                      className="sm-pulse"
                      r={9}
                      fill="none"
                      stroke={SELECT}
                      strokeWidth={2}
                    />
                  )}
                  <circle
                    r={9}
                    fill={active ? SELECT : INK}
                    stroke={PAPER_HALO}
                    strokeWidth={1.5}
                  />
                  <text
                    textAnchor="middle"
                    y={4}
                    fontSize={11}
                    fontWeight={700}
                    fontFamily="Georgia, serif"
                    fill="#f1e6c8"
                  >
                    {n}
                  </text>
                </g>
              );
            })}
          </g>
        );
      })}
    </>
  );
}
