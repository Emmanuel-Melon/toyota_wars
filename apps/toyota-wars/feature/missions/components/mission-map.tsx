import type { Mission } from "@toyota/missions";
import { getMissionLocation, getWorldLocation } from "@/lib/world/locations";
import { cn } from "@/lib/utils";

import styles from "./mission-map.module.css";

type MapPoint = { x: number; y: number };

const HELD_STATUSES = new Set(["active", "secure", "fortified"]);
const HOSTILE_STATUSES = new Set(["hostile", "occupied"]);
const MAP_PADDING = 0.12;

function locationPoint(locationId: string | undefined): MapPoint | undefined {
  return locationId ? getWorldLocation(locationId)?.mapCoords : undefined;
}

function statusClass(status: string | undefined): string {
  if (status && HELD_STATUSES.has(status)) return styles.held;
  if (status && HOSTILE_STATUSES.has(status)) return styles.hostile;
  return styles.contested;
}

export function MissionMap({
  missions,
  selectedIndex,
  onSelect,
}: {
  missions: Mission[];
  selectedIndex: number;
  onSelect: (index: number) => void;
}) {
  const pins = missions.map((mission, index) => {
    const mapping = getMissionLocation(mission.id);
    return {
      mission,
      index,
      place: mapping?.locationName,
      status: mapping
        ? getWorldLocation(mapping.locationId)?.status
        : undefined,
      point: locationPoint(mapping?.locationId),
      destination: locationPoint(mapping?.destinationLocationId),
    };
  });

  const allPoints = pins.flatMap((pin) =>
    [pin.point, pin.destination].filter((point) => point !== undefined),
  );
  if (allPoints.length === 0) return null;

  const xs = allPoints.map((point) => point.x);
  const ys = allPoints.map((point) => point.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX || 1;
  const spanY = Math.max(...ys) - minY || 1;
  const toPercent = (point: MapPoint) => ({
    left:
      (MAP_PADDING + ((point.x - minX) / spanX) * (1 - 2 * MAP_PADDING)) * 100,
    top:
      (MAP_PADDING + ((point.y - minY) / spanY) * (1 - 2 * MAP_PADDING)) * 100,
  });

  const selected = pins[selectedIndex];
  const route =
    selected?.point && selected.destination
      ? { from: toPercent(selected.point), to: toPercent(selected.destination) }
      : undefined;

  return (
    <div
      role="group"
      aria-label="Theatre map: choose mission"
      className={cn(
        styles.map,
        "relative h-full min-h-[200px] overflow-hidden",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          styles.regionLabel,
          "absolute right-5 top-4 font-mono text-[13px] font-medium tracking-[0.4em]",
        )}
      >
        KORDARA
      </span>

      {route ? (
        <>
          <svg
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
          >
            <line
              className={styles.route}
              x1={route.from.left}
              y1={route.from.top}
              x2={route.to.left}
              y2={route.to.top}
            />
          </svg>
          <span
            aria-hidden="true"
            className={styles.destination}
            style={{ left: `${route.to.left}%`, top: `${route.to.top}%` }}
          />
        </>
      ) : null}

      {pins.map((pin) => {
        if (!pin.point) return null;
        const position = toPercent(pin.point);
        const active = pin.index === selectedIndex;
        const number = String(pin.index + 1).padStart(2, "0");

        return (
          <button
            key={pin.mission.id}
            type="button"
            aria-label={`Select ${pin.mission.title}${pin.place ? `, ${pin.place}` : ""}`}
            aria-pressed={active}
            className={styles.pin}
            style={{ left: `${position.left}%`, top: `${position.top}%` }}
            onClick={() => onSelect(pin.index)}
          >
            <span className={styles.brackets}>
              <span className={cn(styles.bracket, styles.bracketTopLeft)} />
              <span className={cn(styles.bracket, styles.bracketTopRight)} />
              <span className={cn(styles.bracket, styles.bracketBottomLeft)} />
              <span className={cn(styles.bracket, styles.bracketBottomRight)} />
            </span>
            <span className={cn(styles.marker, statusClass(pin.status))} />
            <span className={styles.number}>{number}</span>
            <span
              className={cn(
                styles.label,
                position.left > 60 ? styles.labelLeft : styles.labelRight,
              )}
            >
              <span className="block text-[18px] font-bold uppercase leading-none tracking-[0.06em]">
                {pin.mission.title}
              </span>
              <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.12em] opacity-85">
                {number}
                {pin.place ? ` · ${pin.place}` : ""} · D{pin.mission.difficulty}
              </span>
            </span>
          </button>
        );
      })}

      <div className="absolute bottom-3 left-4 flex flex-wrap gap-x-5 gap-y-1 font-mono text-[10px] uppercase tracking-[0.14em] text-ui-text/75">
        <span className="flex items-center gap-2">
          <span className={cn("size-2.5", styles.held)} />
          Held
        </span>
        <span className="flex items-center gap-2">
          <span className={cn("size-2.5", styles.hostile)} />
          Hostile
        </span>
        <span className="flex items-center gap-2">
          <span className={cn("size-2.5", styles.contested)} />
          Contested
        </span>
      </div>
    </div>
  );
}
