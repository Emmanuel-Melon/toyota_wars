// apps/toyota-wars/feature/map/components/SelectionCard.tsx
import type { MissionHere } from "../missionindex";
import { INK } from "../theme";
import type { Faction, Knowledge, MapLocation } from "../types";
import { FloatingPanel } from "./FloatingPanel";

interface Props {
  location: MapLocation;
  knowledge: Knowledge;
  faction?: Faction;
  missions?: MissionHere[];
}

export function SelectionCard({
  location,
  knowledge,
  faction,
  missions,
}: Props) {
  const rumored = knowledge === "rumored";
  const confirmed = knowledge === "confirmed";

  const control = confirmed
    ? faction
      ? `Held by ${faction.name}`
      : "Held by no one"
    : "Control unconfirmed";

  return (
    <FloatingPanel
      style={{
        left: 12,
        bottom: 12,
        maxWidth: 320,
        padding: "10px 12px",
        background: "rgba(226, 211, 176, 0.96)",
        border: "1px solid rgba(43,32,18,.6)",
        color: INK,
        font: "14px/1.45 Georgia, serif",
        cursor: "default",
      }}
    >
      <div style={{ fontSize: 17, fontWeight: 700 }}>
        {rumored ? "Unconfirmed report" : location.name}
      </div>

      {rumored ? (
        <div>Something has been reported here. It has not been verified.</div>
      ) : (
        <>
          <div>
            {control}
            {confirmed && ` (${location.status})`}
          </div>
          {location.coordinatesLabel && (
            <div style={{ opacity: 0.75 }}>{location.coordinatesLabel}</div>
          )}
          <div style={{ marginTop: 6 }}>{location.summary}</div>
          {missions?.map(({ mission, n }) => (
            <div key={mission.missionId} style={{ marginTop: 6 }}>
              Mission {n}: {mission.missionName}
            </div>
          ))}
        </>
      )}
    </FloatingPanel>
  );
}
