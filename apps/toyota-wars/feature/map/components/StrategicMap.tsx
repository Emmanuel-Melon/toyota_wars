// apps/toyota-wars/feature/map/components/StrategicMap.tsx
import { useMemo, useState, type CSSProperties } from "react";
import { RES } from "../constants";
import { WORLD } from "../drawBaseLayers";
import { useBaseLayer } from "../hooks/useBaseLayer";
import { useMapView } from "../hooks/useMapView";
import { indexMissionsByLocation } from "../missionindex";
import { MAP_CSS, STRIPES_ID } from "../theme";
import type {
  Faction,
  Knowledge,
  MapLocation,
  MissionLocation,
} from "../types";
import { MapControls } from "./MapControls";
import { MapLegend } from "./MapLegend";
import { Marker } from "./Marker";
import { MissionPins } from "./MissionPins";
import { RegionLabels } from "./RegionLabels";
import { RouteLayer } from "./RouteLayer";
import { SelectionCard } from "./SelectionCard";

export interface StrategicMapProps {
  /** Already resolved with campaign overrides (see resolveLocations). Keep the array referentially stable. */
  locations: MapLocation[];
  factions: Record<string, Faction>;
  /** What the player knows. Omit to show everything as confirmed. */
  knowledge?: Record<string, Knowledge>;
  missions?: MissionLocation[];
  activeMissionId?: string;
  fog?: boolean;
  parchmentSrc?: string;
  onSelect?: (locationId: string | null) => void;
  className?: string;
  style?: CSSProperties;
}

export function StrategicMap({
  locations,
  factions,
  knowledge: knowledgeProp,
  missions = [],
  activeMissionId,
  fog = true,
  parchmentSrc,
  onSelect,
  className,
  style,
}: StrategicMapProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { containerRef, containerProps, view, rel, ready, didDrag, zoomBy } =
    useMapView();

  const knowledge = useMemo<Record<string, Knowledge>>(
    () =>
      knowledgeProp ??
      Object.fromEntries(
        locations.map((l) => [l.id, "confirmed" as Knowledge]),
      ),
    [knowledgeProp, locations],
  );
  const kn = (id: string): Knowledge => knowledge[id] ?? "unknown";

  const canvasRef = useBaseLayer({
    locations,
    factions,
    knowledge,
    fog,
    parchmentSrc,
  });

  const select = (id: string | null) => {
    setSelectedId(id);
    onSelect?.(id);
  };

  // ----- derived render data ------------------------------------------------
  const scale = 1 / view.k;

  const visible = useMemo(
    () => locations.filter((l) => (knowledge[l.id] ?? "unknown") !== "unknown"),
    [locations, knowledge],
  );
  const byId = useMemo(
    () => new Map(locations.map((l) => [l.id, l])),
    [locations],
  );
  const missionIndex = useMemo(
    () => indexMissionsByLocation(missions),
    [missions],
  );

  const regions = visible.filter((l) => l.category === "region");
  // The selected marker is drawn last so it sits on top.
  const pins = visible
    .filter((l) => l.category !== "region")
    .sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId));

  const routes = missions.filter(
    (m) =>
      m.destinationLocationId &&
      kn(m.locationId) !== "unknown" &&
      kn(m.destinationLocationId) !== "unknown",
  );

  const legendFactions = useMemo(() => {
    const seen = new Map<string, Faction>();
    for (const l of visible) {
      if (
        (knowledge[l.id] ?? "unknown") !== "confirmed" ||
        !l.controllingFactionId
      )
        continue;
      const f = factions[l.controllingFactionId];
      if (f) seen.set(f.id, f);
    }
    return [...seen.values()];
  }, [visible, knowledge, factions]);

  const selected = selectedId ? byId.get(selectedId) : undefined;

  return (
    <div
      ref={containerRef}
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        touchAction: "none",
        background: "#1b140b",
        cursor: "grab",
        userSelect: "none",
        minHeight: 320,
        ...style,
      }}
      {...containerProps}
      onClick={() => {
        if (!didDrag.current) select(null);
      }}
    >
      <style>{MAP_CSS}</style>

      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: WORLD,
          height: WORLD,
          transformOrigin: "0 0",
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
          visibility: ready ? "visible" : "hidden",
        }}
      >
        <canvas
          ref={canvasRef}
          width={RES}
          height={RES}
          style={{ display: "block", width: WORLD, height: WORLD }}
        />

        <svg
          width={WORLD}
          height={WORLD}
          viewBox={`0 0 ${WORLD} ${WORLD}`}
          style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}
          role="img"
          aria-label="Strategic map of Kordara"
        >
          <defs>
            <pattern
              id={STRIPES_ID}
              width="4"
              height="4"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(45)"
            >
              <rect width="1.6" height="4" fill="rgba(255,255,255,0.6)" />
            </pattern>
          </defs>

          <RegionLabels regions={regions} />
          <RouteLayer
            routes={routes}
            byId={byId}
            scale={scale}
            activeMissionId={activeMissionId}
          />

          {pins.map((loc) => (
            <Marker
              key={loc.id}
              loc={loc}
              faction={
                loc.controllingFactionId
                  ? factions[loc.controllingFactionId]
                  : undefined
              }
              knowledge={kn(loc.id)}
              scale={scale}
              selected={loc.id === selectedId}
              showLabel={
                loc.category !== "installation" ||
                rel >= 1.35 ||
                loc.id === selectedId ||
                missionIndex.has(loc.id)
              }
              onSelect={() => select(loc.id)}
            />
          ))}

          <MissionPins
            locations={pins}
            missionIndex={missionIndex}
            scale={scale}
            activeMissionId={activeMissionId}
          />
        </svg>
      </div>

      <MapControls
        onZoomIn={() => zoomBy(1.4)}
        onZoomOut={() => zoomBy(1 / 1.4)}
      />
      <MapLegend factions={legendFactions} />

      {selected && (
        <SelectionCard
          location={selected}
          knowledge={kn(selected.id)}
          faction={
            selected.controllingFactionId
              ? factions[selected.controllingFactionId]
              : undefined
          }
          missions={missionIndex.get(selected.id)}
        />
      )}
    </div>
  );
}
