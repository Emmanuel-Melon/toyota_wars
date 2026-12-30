"use client";

import React from "react";
import { TACTICAL_TABS } from "./tactical-drawer.constants";
import type { TacticalTabId } from "./tactical-drawer.types";

interface TacticalTabStripProps {
  activeTab: TacticalTabId;
  badges?: Partial<Record<TacticalTabId, number>>;
  onSelectTab: (tab: TacticalTabId) => void;
}

export function TacticalTabStrip({
  activeTab,
  badges = {},
  onSelectTab,
}: TacticalTabStripProps) {
  return (
    <div
      role="tablist"
      aria-label="Control categories"
      className="grid grid-cols-5 gap-[2px]"
    >
      {TACTICAL_TABS.map(({ id, label, Icon }) => {
        const isActive = activeTab === id;
        const badge = badges[id];

        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={isActive}
            title={label}
            onClick={() => onSelectTab(id)}
            className={`
              relative h-[54px] flex items-center justify-center
              border-b-2 transition-colors focus:outline-none
              ${
                isActive
                  ? "bg-[#294B54] text-[#F5EFE0] border-[#172C32] shadow-inner"
                  : "bg-[#6D8D96] text-[#ECE4D0] hover:bg-[#5E7E87] border-[#4F6D75]"
              }
            `}
          >
            <Icon className="w-6 h-6" strokeWidth={2.4} />

            {typeof badge === "number" && badge > 0 && (
              <span
                className="
                  absolute bottom-[2px] right-[2px] min-w-[14px] h-[14px] px-[2px]
                  rounded-full bg-[#8E1D24]/90 text-[#F8F1E1]
                  font-sans text-[9px] font-bold leading-none
                  flex items-center justify-center border border-[#2A090C]/60
                "
              >
                {badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
