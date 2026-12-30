"use client";

import React from "react";
import { Crosshair } from "lucide-react";
import { BANNER_CLIP_PATH, SPECIALTY_ICON_MAP } from "./squad-hud.constants";
import { SquadPortrait } from "./SquadPortrait";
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
  onSelect: (characterId: CharacterId) => void;
}

export function InactiveSquadBanner({
  member,
  character,
  runtime,
  onSelect,
}: InactiveSquadBannerProps) {
  const isDowned = runtime?.isDowned ?? false;
  const healthPercent = Math.round((runtime?.healthRatio ?? 1) * 100);
  const SpecialtyIcon =
    SPECIALTY_ICON_MAP[member.gameplay.specialty] ?? Crosshair;

  return (
    <button
      type="button"
      disabled={isDowned}
      onClick={() => onSelect(member.characterId as CharacterId)}
      title={`Switch to ${character.rank} ${character.name} [${member.slot}]`}
      className="
        group relative mt-0.5 focus:outline-none
        transition-transform duration-150 hover:-translate-y-0.5 active:translate-y-0
        disabled:opacity-50 disabled:cursor-not-allowed
      "
    >
      <div
        style={{ clipPath: BANNER_CLIP_PATH }}
        className="
          relative w-[72px] h-[96px] p-[4px]
          bg-[#467D8E] group-hover:bg-[#5593A6]
          shadow-[0_4px_12px_rgba(0,0,0,0.4)]
          transition-colors
        "
      >
        {/* Inner Portrait Frame */}
        <div className="relative w-full h-[58px] bg-[#1C2428] border border-[#141A1D] overflow-hidden">
          <SquadPortrait
            portrait={character.portrait}
            alt={character.name}
            name={character.name}
            className={`w-full h-full object-cover object-top transition-all ${
              isDowned ? "grayscale contrast-125" : ""
            }`}
          />

          {/* Slot Hotkey Hint */}
          <span
            className="
              absolute top-0 left-0 px-1 py-[1px]
              bg-[#141A1D]/80 text-[#D9EEF5] font-mono text-[9px] font-bold leading-none
            "
          >
            {member.slot}
          </span>
        </div>

        {/* Lower Banner Health Strip */}
        <div className="mt-1.5 px-1">
          <div className="h-[3px] w-full bg-[#173038]/60 overflow-hidden">
            <div
              className="h-full bg-[#CBEAF4] transition-all duration-200"
              style={{ width: `${healthPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Circular Specialty Badge */}
      <div
        className="
          absolute top-[42px] -right-1 w-[24px] h-[24px] rounded-full
          bg-[#74B6CE] border-2 border-[#E8F6FA]
          flex items-center justify-center text-[#12262E]
          shadow-sm
        "
      >
        <SpecialtyIcon className="w-3 h-3" strokeWidth={2.5} />
      </div>
    </button>
  );
}
