// apps/toyota-wars/feature/map/components/Marker.tsx
import {
  INK,
  PAPER_HALO,
  SELECT,
  STRIPES_ID,
  UNCONFIRMED_FILL,
} from "../theme";
import type { Faction, Knowledge, MapLocation } from "../types";

interface Props {
  loc: MapLocation;
  faction?: Faction;
  knowledge: Knowledge;
  /** 1 / zoom, so the marker keeps a constant size on screen. */
  scale: number;
  selected: boolean;
  showLabel: boolean;
  onSelect: () => void;
}

export function Marker({
  loc,
  faction,
  knowledge,
  scale,
  selected,
  showLabel,
  onSelect,
}: Props) {
  const confirmed = knowledge === "confirmed";
  const rumored = knowledge === "rumored";
  const fill = confirmed && faction ? faction.color : UNCONFIRMED_FILL;
  // Status is intel too: it only shows once control is confirmed.
  const status = confirmed ? loc.status : "";

  return (
    <g
      className="sm-marker"
      transform={`translate(${loc.mapCoords.x} ${loc.mapCoords.y}) scale(${scale})`}
      role="button"
      tabIndex={0}
      aria-label={rumored ? "Unconfirmed report" : loc.name}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
    >
      <circle
        className="sm-hit"
        r={21}
        fill="transparent"
        stroke="transparent"
      />
      {selected && (
        <circle r={22} fill="none" stroke={SELECT} strokeWidth={2.2} />
      )}

      <StatusRings status={status} fill={fill} />

      <Shape
        category={loc.category}
        fill={rumored ? "rgba(154, 142, 118, 0.25)" : fill}
        dashed={rumored}
      />
      {status === "occupied" && (
        <Shape
          category={loc.category}
          fill={`url(#${STRIPES_ID})`}
          stroke="none"
        />
      )}

      {rumored && (
        <text
          textAnchor="middle"
          y={4.5}
          fontSize={13}
          fontWeight={700}
          fontFamily="Georgia, serif"
          fill={INK}
        >
          ?
        </text>
      )}

      {showLabel && (
        <Label
          loc={loc}
          faction={faction}
          rumored={rumored}
          confirmed={confirmed}
        />
      )}
    </g>
  );
}

function Shape({
  category,
  fill,
  stroke = INK,
  dashed = false,
}: {
  category: MapLocation["category"];
  fill: string;
  stroke?: string;
  dashed?: boolean;
}) {
  const p = {
    fill,
    stroke,
    strokeWidth: 1.6,
    strokeDasharray: dashed ? "3 2" : undefined,
  };
  switch (category) {
    case "installation":
      return <rect x={-8} y={-8} width={16} height={16} {...p} />;
    case "naturalFeature":
      return (
        <rect
          x={-7}
          y={-7}
          width={14}
          height={14}
          transform="rotate(45)"
          {...p}
        />
      );
    default:
      return <circle r={9} {...p} />;
  }
}

function StatusRings({ status, fill }: { status: string; fill: string }) {
  switch (status) {
    case "besieged":
      return (
        <>
          <circle
            className="sm-pulse"
            r={15}
            fill="none"
            stroke={fill}
            strokeWidth={2}
          />
          <circle r={15} fill="none" stroke={INK} strokeWidth={1.4} />
        </>
      );
    case "contested":
      return (
        <circle
          r={15}
          fill="none"
          stroke={INK}
          strokeWidth={1.6}
          strokeDasharray="4 3"
        />
      );
    case "fortified":
      return (
        <>
          <circle r={14} fill="none" stroke={INK} strokeWidth={1.4} />
          <circle r={18} fill="none" stroke={INK} strokeWidth={1.4} />
        </>
      );
    case "secure":
    case "active":
    case "hostile":
      return (
        <circle
          r={14}
          fill="none"
          stroke={INK}
          strokeWidth={1}
          strokeOpacity={0.7}
        />
      );
    default:
      return null;
  }
}

function Label({
  loc,
  faction,
  rumored,
  confirmed,
}: {
  loc: MapLocation;
  faction?: Faction;
  rumored: boolean;
  confirmed: boolean;
}) {
  return (
    <g
      pointerEvents="none"
      fontFamily="Georgia, 'Times New Roman', serif"
      textAnchor="middle"
    >
      <text
        y={31}
        fontSize={13}
        fontWeight={600}
        fill={INK}
        stroke={PAPER_HALO}
        strokeWidth={3.5}
        paintOrder="stroke"
        fontStyle={loc.category === "naturalFeature" ? "italic" : "normal"}
      >
        {rumored ? "Unconfirmed" : loc.name}
      </text>
      {confirmed && faction && (
        <text
          y={44}
          fontSize={11}
          fill={INK}
          stroke={PAPER_HALO}
          strokeWidth={3}
          paintOrder="stroke"
        >
          {faction.shortName}
        </text>
      )}
    </g>
  );
}
