"use client";

import React, { useState } from "react";
import { DEFAULT_SECTIONS_BY_TAB } from "./tactical-drawer.constants";
import { TacticalTabStrip } from "./TacticalTabStrip";
import { TacticalSectionBlock } from "./TacticalSectionBlock";
import type {
  TacticalSectionGroup,
  TacticalTabId,
} from "./tactical-drawer.types";

interface TacticalControlsDrawerProps {
  activeTab?: TacticalTabId;
  onTabChange?: (tab: TacticalTabId) => void;
  tabBadges?: Partial<Record<TacticalTabId, number>>;
  sectionsByTab?: Partial<Record<TacticalTabId, TacticalSectionGroup[]>>;
  onSectionInfo?: (sectionId: string) => void;
}

export function TacticalControlsDrawer({
  activeTab: controlledTab,
  onTabChange,
  tabBadges = { orders: 2, intel: 1 },
  sectionsByTab,
  onSectionInfo,
}: TacticalControlsDrawerProps) {
  const [internalTab, setInternalTab] = useState<TacticalTabId>("orders");
  const [collapsedSections, setCollapsedSections] = useState<
    Record<string, boolean>
  >({});

  const currentTab = controlledTab ?? internalTab;
  const sections =
    sectionsByTab?.[currentTab] ?? DEFAULT_SECTIONS_BY_TAB[currentTab];

  const handleSelectTab = (tab: TacticalTabId) => {
    if (!controlledTab) setInternalTab(tab);
    onTabChange?.(tab);
  };

  const toggleSection = (sectionId: string) => {
    setCollapsedSections((prev) => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  return (
    <aside
      className="pointer-events-auto w-[340px] select-none font-serif text-[#1E1B16]"
      aria-label="Tactical Controls"
    >
      <TacticalTabStrip
        activeTab={currentTab}
        badges={tabBadges}
        onSelectTab={handleSelectTab}
      />

      <div className="mt-[2px] flex flex-col gap-2">
        {sections.map((section) => {
          const isCollapsed =
            collapsedSections[section.id] ?? section.defaultExpanded === false;

          return (
            <TacticalSectionBlock
              key={section.id}
              section={section}
              isCollapsed={isCollapsed}
              onToggleCollapse={toggleSection}
              onSectionInfo={onSectionInfo}
            />
          );
        })}
      </div>
    </aside>
  );
}
