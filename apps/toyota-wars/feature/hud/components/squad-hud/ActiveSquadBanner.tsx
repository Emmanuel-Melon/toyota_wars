"use client";

import React from "react";
import { Footprints } from "lucide-react";
import { BANNER_CLIP_PATH } from "./squad-hud.constants";
import { SquadPortrait } from "./SquadPortrait";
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

export function ActiveSquadBanner({
  member,
  character,
  runtime,
}: ActiveSquadBannerProps) {
  const healthPercent = Math.round((runtime?.healthRatio ?? 1) * 100);

  return (
    <div className="relative flex-shrink-0">
      <div
        style={{ clipPath: BANNER_CLIP_PATH }}
        className="relative w-[96px] h-[126px] bg-[#D5C9A8] p-[6px] shadow-[0_6px_16px_rgba(0,0,0,0.45)] transition-transform duration-150"
      >
        {/* Inner Portrait Frame */}
        <div className="relative w-full h-[76px] bg-[#1D2226] border-2 border-[#23272A] overflow-hidden">
          <SquadPortrait
            portrait={character.portrait}
            alt={character.name}
            name={character.name}
            className="w-full h-full object-cover object-top"
          />

          {/* Hotkey / Slot Badge */}
          <span
            className="
              absolute bottom-0 right-0 px-1.5 py-[1px]
              bg-[#1D2226]/90 text-[#F5EFE0] font-mono text-[11px] font-bold
              leading-none border-t border-l border-[#D5C9A8]/60
            "
          >
            {member.slot}
          </span>
        </div>

        {/* Lower Banner Health Bar & Callsign */}
        <div className="mt-2 px-1">
          <div className="h-[4px] w-full bg-[#3A352A]/40 overflow-hidden">
            <div
              className="h-full bg-[#2E342B] transition-all duration-200"
              style={{ width: `${healthPercent}%` }}
            />
          </div>
          <p className="mt-1 text-center font-mono text-[9px] font-bold tracking-wider text-[#26231C] uppercase truncate">
            {character.callsign.replace("IRON JACKAL ", "IJ-")}
          </p>
        </div>
      </div>

      {/* Overlapping Crimson Sub-Portrait / Stance Badge */}
      <div
        style={{ clipPath: BANNER_CLIP_PATH }}
        className="
          absolute -bottom-3 -right-2.5 w-[36px] h-[52px]
          bg-[#7D2434] p-[3px] shadow-md
        "
      >
        <div className="w-full h-[26px] bg-[#1B1E21] border border-[#E6D8C3]/70 overflow-hidden flex items-center justify-center">
          {runtime?.subBadge?.portrait ? (
            <img
              src={`/${runtime.subBadge.portrait}`}
              alt="Target"
              className="w-full h-full object-cover"
            />
          ) : (
            <span className="text-[9px] font-mono font-bold text-[#F3E9D2]">
              {member.isLeader ? "CMD" : "ALY"}
            </span>
          )}
        </div>
        <div className="mt-[3px] flex justify-center text-[#F3E9D2]">
          <Footprints className="w-3 h-3" strokeWidth={2.4} />
        </div>
      </div>
    </div>
  );
}
