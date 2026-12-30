"use client";

import React from "react";
import { Info, Plus, Minus } from "lucide-react";
import { TacticalActionRow } from "./TacticalActionRow";
import type { TacticalSectionGroup } from "./tactical-drawer.types";

interface TacticalSectionBlockProps {
  section: TacticalSectionGroup;
  isCollapsed: boolean;
  onToggleCollapse: (sectionId: string) => void;
  onSectionInfo?: (sectionId: string) => void;
}

export function TacticalSectionBlock({
  section,
  isCollapsed,
  onToggleCollapse,
  onSectionInfo,
}: TacticalSectionBlockProps) {
  const isPrimary = section.variant === "primary";
  const rowTone = section.rowTone ?? (isPrimary ? "gold" : "sand");

  return (
    <div className="flex flex-col">
      {/* Section Header Bar */}
      <div
        className={`
          flex items-center justify-between px-3 py-[6px]
          shadow-[0_2px_6px_rgba(0,0,0,0.35)]
          ${
            isPrimary
              ? "bg-[#192023] text-[#F3ECE0] border-b border-[#0E1214]"
              : "bg-[#6E8E97] text-[#1A2124] border-b border-[#537078]"
          }
        `}
      >
        <span className="text-[17px] font-bold tracking-tight leading-none">
          {section.title}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSectionInfo?.(section.id)}
            aria-label={`${section.title} details`}
            className={`
              w-[18px] h-[18px] rounded-full flex items-center justify-center
              transition-opacity hover:opacity-100 opacity-85
              ${
                isPrimary
                  ? "bg-[#3C464B] text-[#E6DFD1]"
                  : "bg-[#4A646C] text-[#E6DFD1]"
              }
            `}
          >
            <Info className="w-3 h-3" strokeWidth={2.5} />
          </button>

          <button
            type="button"
            aria-expanded={!isCollapsed}
            aria-label={
              isCollapsed
                ? `Expand ${section.title}`
                : `Collapse ${section.title}`
            }
            onClick={() => onToggleCollapse(section.id)}
            className={`
              w-[18px] h-[18px] rounded-full flex items-center justify-center
              transition-opacity hover:opacity-100 opacity-85
              ${
                isPrimary
                  ? "bg-[#3C464B] text-[#E6DFD1]"
                  : "bg-[#4A646C] text-[#E6DFD1]"
              }
            `}
          >
            {isCollapsed ? (
              <Plus className="w-3 h-3" strokeWidth={2.6} />
            ) : (
              <Minus className="w-3 h-3" strokeWidth={2.6} />
            )}
          </button>
        </div>
      </div>

      {/* Action Rows */}
      {!isCollapsed && (
        <div className="mt-[4px] flex flex-col gap-[5px]">
          {section.items.map((item) => (
            <TacticalActionRow key={item.id} item={item} rowTone={rowTone} />
          ))}
        </div>
      )}
    </div>
  );
}
