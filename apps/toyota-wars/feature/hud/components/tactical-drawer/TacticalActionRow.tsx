"use client";

import React from "react";
import { Plus } from "lucide-react";
import { ACTION_ICON_MAP, TILE_STYLE_MAP } from "./tactical-drawer.constants";
import type { TacticalActionItem } from "./tactical-drawer.types";

interface TacticalActionRowProps {
  item: TacticalActionItem;
  rowTone: "gold" | "sand";
}

export function TacticalActionRow({ item, rowTone }: TacticalActionRowProps) {
  const ItemIcon = ACTION_ICON_MAP[item.iconKey];

  return (
    <button
      type="button"
      onClick={item.onTrigger}
      className="
        group flex items-stretch w-full text-left
        shadow-[0_2px_5px_rgba(0,0,0,0.32)]
        focus:outline-none
      "
    >
      {/* Left Square Icon Emblem */}
      <div
        className={`
          w-[42px] h-[42px] flex-shrink-0 border
          flex items-center justify-center
          ${TILE_STYLE_MAP[item.accent]}
        `}
      >
        <ItemIcon className="w-5 h-5" strokeWidth={2.3} />
      </div>

      {/* Right Warm Bar */}
      <div
        className={`
          flex-1 flex items-center justify-between px-3
          transition-colors
          ${
            rowTone === "gold"
              ? "bg-[#D9BA5A] group-hover:bg-[#E3C566] text-[#1E1A11]"
              : "bg-[#C7BC9C] group-hover:bg-[#D2C7A8] text-[#221F18]"
          }
        `}
      >
        <span className="text-[14px] font-bold leading-tight">
          {item.label}
        </span>

        <span
          className="
            ml-2 w-[16px] h-[16px] rounded-full
            border border-[#3E3520]/60 text-[#2E2717]
            flex items-center justify-center flex-shrink-0
            group-hover:scale-105 transition-transform
          "
        >
          <Plus className="w-3 h-3" strokeWidth={2.5} />
        </span>
      </div>
    </button>
  );
}
