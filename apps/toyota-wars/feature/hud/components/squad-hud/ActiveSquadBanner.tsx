"use client";

import React from "react";
import { Shield } from "lucide-react";
import type {
  CharacterProfile,
  SquadMember,
  SquadMemberRuntimeState,
} from "./squad-hud.types";

interface ActiveSquadBannerProps {
  member: SquadMember;
  character: CharacterProfile;
  runtime?: SquadMemberRuntimeState;
}

const HULL_SEGMENTS = 5;

export function ActiveSquadBanner({
  member,
  character,
  runtime,
}: ActiveSquadBannerProps) {
  const ratio = Math.max(0, Math.min(1, runtime?.healthRatio ?? 1));
  const healthPercent = Math.round(ratio * 100);

  return (
    <div
      className="
        relative flex w-[144px] flex-col gap-1.5 rounded-[2px]
        border border-[rgb(240_168_70/0.42)] border-r-2 border-r-[#f0a846]
        bg-[linear-gradient(270deg,rgba(26,32,22,0.9)_0%,rgba(28,34,24,0.78)_75%,rgba(28,34,24,0.45)_100%)]
        px-2.5 py-1.5 backdrop-blur-[4px]
        shadow-[0_4px_16px_rgba(0,0,0,0.42)]
      "
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[2px] border border-[#f0a846]/60 bg-[#1b2017]/90 font-mono text-[9px] font-bold leading-none text-[#f0a846]">
            {member.slot}
          </span>
          <span className="truncate font-sans text-[11.5px] font-semibold tracking-[0.02em] text-[#f5f0e3]">
            {character.callsign.replace(/^IRON JACKAL\s*/i, "IJ-")}
          </span>
        </div>
        <Shield className="h-3.5 w-3.5 shrink-0 text-[#f0a846]" strokeWidth={2} />
      </div>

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
          const fill = Math.max(0, Math.min(1, (ratio - segStart) / segSize));
          return (
            <span
              key={idx}
              className="h-[3.5px] overflow-hidden rounded-[1px] bg-black/55"
            >
              <span
                className="block h-full bg-[#f3eee1] transition-all duration-200"
                style={{ width: `${fill * 100}%` }}
              />
            </span>
          );
        })}
      </div>
    </div>
  );
}
