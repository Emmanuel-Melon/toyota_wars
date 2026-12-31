"use client";

import React from "react";
import { Crosshair } from "lucide-react";
import { SPECIALTY_ICON_MAP } from "./squad-hud.constants";
import type {
  CharacterId,
  CharacterProfile,
  SquadMember,
  SquadMemberRuntimeState,
} from "./squad-hud.types";

interface InactiveSquadBannerProps {
  member: SquadMember;
  character: CharacterProfile;
  runtime?: SquadMemberRuntimeState;
  expanded?: boolean;
  onSelect: (characterId: CharacterId) => void;
}

const HULL_SEGMENTS = 5;

function shortCallsign(callsign: string): string {
  return callsign.replace(/^IRON JACKAL\s*/i, "IJ-");
}

export function InactiveSquadBanner({
  member,
  character,
  runtime,
  expanded = false,
  onSelect,
}: InactiveSquadBannerProps) {
  const isDowned = runtime?.isDowned ?? false;
  const ratio = Math.max(0, Math.min(1, runtime?.healthRatio ?? 1));
  const healthPercent = Math.round(ratio * 100);
  const SpecialtyIcon =
    SPECIALTY_ICON_MAP[member.gameplay.specialty] ?? Crosshair;

  const isCritical = !isDowned && ratio <= 0.35;
  const isWarning = !isDowned && !isCritical && ratio <= 0.65;

  const segmentFillClass = isDowned
    ? "bg-[#ebe6d8]/15"
    : isCritical
      ? "bg-[#dc4a3a] shadow-[0_0_6px_rgba(220,74,58,0.55)]"
      : isWarning
        ? "bg-[#f0a846]"
        : "bg-[#b9dce6]";

  return (
    <button
      type="button"
      disabled={isDowned}
      onClick={() => onSelect(member.characterId as CharacterId)}
      title={`Switch to ${character.rank} ${character.name} [${member.slot}]`}
      className="
        group relative flex w-[144px] flex-col gap-1.5 rounded-[2px]
        border border-[rgb(176_164_126/0.28)] border-r-2 border-r-[#9ec9d6]/70
        bg-[linear-gradient(270deg,rgba(26,32,22,0.88)_0%,rgba(28,34,24,0.74)_75%,rgba(28,34,24,0.42)_100%)]
        px-2.5 py-1.5 text-left backdrop-blur-[4px]
        shadow-[0_4px_14px_rgba(0,0,0,0.38)]
        transition-all duration-150
        hover:border-[rgb(212_204_182/0.55)] hover:border-r-[#f0a846]
        focus:outline-none focus-visible:ring-1 focus-visible:ring-[#f0a846]
        disabled:cursor-not-allowed disabled:opacity-45 disabled:border-r-[#dc4a3a]/40
      "
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span
            className="
              inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px]
              border border-[rgb(212_204_182/0.35)] bg-[#1b2017]/90
              font-mono text-[9px] font-bold leading-none text-[#ebe6d8]/85
              group-hover:border-[#f0a846]/80 group-hover:text-[#f5f0e3]
            "
          >
            {member.slot}
          </span>
          <span className="truncate font-sans text-[11.5px] font-semibold tracking-[0.02em] text-[#f3eee1]">
            {shortCallsign(character.callsign)}
          </span>
        </div>

        <span
          className={`flex h-4 w-4 shrink-0 items-center justify-center ${
            isDowned
              ? "text-[#e05a4a]/75"
              : isCritical
                ? "text-[#e56b5d]"
                : "text-[#a9d4e0]"
          }`}
          aria-hidden="true"
        >
          <SpecialtyIcon className="h-3.5 w-3.5" strokeWidth={2} />
        </span>
      </div>

      {expanded ? (
        <div className="flex items-center justify-between gap-1 text-[9.5px] leading-none">
          <span className="truncate font-sans text-[#ebe6d8]/72">
            {character.name}
          </span>
          <span className="shrink-0 font-mono tabular-nums text-[#a9d4e0]/85">
            {isDowned ? "DOWN" : `${healthPercent}%`}
          </span>
        </div>
      ) : null}

      {/* 5-segment tactical hull bar */}
      <div
        className="grid grid-cols-5 gap-[2px]"
        role="progressbar"
        aria-label={`${character.name} hull`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={healthPercent}
      >
        {Array.from({ length: HULL_SEGMENTS }, (_, idx) => {
          const segStart = idx / HULL_SEGMENTS;
          const segSize = 1 / HULL_SEGMENTS;
          const fill = Math.max(
            0,
            Math.min(1, (ratio - segStart) / segSize),
          );
          return (
            <span
              key={idx}
              className="h-[3.5px] overflow-hidden rounded-[1px] bg-black/55"
            >
              <span
                className={`block h-full transition-all duration-200 ${segmentFillClass}`}
                style={{ width: `${fill * 100}%` }}
              />
            </span>
          );
        })}
      </div>
    </button>
  );
}
