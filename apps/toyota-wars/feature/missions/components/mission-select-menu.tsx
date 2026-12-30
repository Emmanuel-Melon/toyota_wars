"use client";

import { useEffect, useState } from "react";

import {
  MenuButton,
  MenuKey,
  MenuShell,
  MenuStatusBar,
} from "@/feature/menu/components/menu-parts";
import { MissionMap } from "@/feature/missions/components/mission-map";
import type { Mission } from "@toyota/missions";
import {
  allOrderedMissions,
  tutorialMissionId,
} from "@/lib/missions/missions.registry";
import {
  formatMissionLocationName,
  getMissionLocation,
  getWorldLocation,
} from "@/lib/world/locations";
import { cn } from "@/lib/utils";
import {
  playMenuConfirm,
  playMenuNavigate,
  preloadMenuSfx,
} from "@/lib/audio/menu-sfx";

const MAX_DIFFICULTY = 5;

function selectableMissions(): Mission[] {
  const tutorialId = tutorialMissionId();
  return allOrderedMissions().filter((mission) => mission.id !== tutorialId);
}

function hostileCount(mission: Mission): number {
  return mission.squads
    .filter((squad) => squad.team === "enemy")
    .reduce((total, squad) => total + squad.units.length, 0);
}

export function MissionSelectMenu({
  onLaunch,
  onBack,
}: {
  onLaunch: (mission: Mission) => void;
  onBack: () => void;
}) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const missions = selectableMissions();
  const selected = missions[selectedIndex];

  useEffect(() => {
    preloadMenuSfx();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      setSelectedIndex((current) => {
        const next = (current + direction + missions.length) % missions.length;
        if (next !== current) playMenuNavigate();
        return next;
      });
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [missions.length]);

  if (!selected) return null;

  const hostiles = hostileCount(selected);
  const objectives = selected.objectives.filter(
    (objective) => !objective.hidden,
  );
  const mapping = getMissionLocation(selected.id);
  const location = mapping ? getWorldLocation(mapping.locationId) : undefined;
  const opNumber = String(selectedIndex + 1).padStart(2, "0");

  return (
    <MenuShell
      label="Mission selection"
      width="map"
      status={
        <MenuStatusBar
          items={[
            "Campaign",
            "Choose mission",
            `Kordara theatre · ${missions.length} operations`,
          ]}
        >
          <MenuKey keys="← →">Browse</MenuKey>
        </MenuStatusBar>
      }
    >
      <h1 className="sr-only">Choose mission</h1>
      <div className="sr-only" aria-live="polite">
        {`Selected mission: ${selected.title}`}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(300px,400px)] gap-6 text-left max-[919px]:gap-4 max-[699px]:grid-cols-1">
        <div className="h-[min(720px,calc(100dvh-112px))] max-[699px]:h-[320px]">
          <MissionMap
            missions={missions}
            selectedIndex={selectedIndex}
            onSelect={(index) => {
              setSelectedIndex((current) => {
                if (index !== current) playMenuNavigate();
                return index;
              });
            }}
          />
        </div>

        <section
          aria-label="Selected mission"
          className="flex max-h-[min(720px,calc(100dvh-112px))] flex-col overflow-y-auto border border-ui-secondary/40 bg-ui-panel/90 max-[699px]:max-h-none"
        >
          <div className="border-b border-ui-secondary/25 px-6 py-5">
            <div className="flex justify-between gap-3 font-mono text-[11px] font-semibold uppercase tracking-[0.18em]">
              <span className="text-ui-primary">
                Op {opNumber}
                {mapping ? ` · ${formatMissionLocationName(mapping)}` : ""}
              </span>
            </div>
            {location ? (
              <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ui-text/70">
                {location.coordinatesLabel ?? location.status}
              </div>
            ) : null}
            <h2 className="mt-2.5 text-[42px] font-bold uppercase leading-[0.92] tracking-[0.02em] text-hud-bone">
              {selected.title}
            </h2>
            <div className="mt-3.5 flex items-center gap-2.5 font-mono text-[10px] font-semibold tracking-[0.16em] text-ui-text/70">
              THREAT
              <span className="flex gap-[3px]" aria-hidden="true">
                {Array.from({ length: MAX_DIFFICULTY }, (_, index) => (
                  <span
                    key={index}
                    className={cn(
                      "h-1.5 w-4",
                      index < selected.difficulty
                        ? "bg-ui-primary"
                        : "bg-ui-secondary/30",
                    )}
                  />
                ))}
              </span>
              {selected.difficulty} / {MAX_DIFFICULTY}
            </div>
            <p className="mt-3.5 font-mono text-[13px] leading-[1.6] text-ui-text">
              {selected.briefing}
            </p>
          </div>

          <div className="border-b border-ui-secondary/25 px-6 py-4">
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-ui-text/70">
              Objectives
            </h3>
            <ul className="mt-3 flex flex-col gap-2.5 font-mono text-[13px]">
              {objectives.length > 0 ? (
                objectives.map((objective) => (
                  <li key={objective.id} className="flex gap-3">
                    <span
                      className={
                        objective.required
                          ? "text-ui-primary"
                          : "text-ui-text/70"
                      }
                    >
                      {objective.required ? "[REQ]" : "[OPT]"}
                    </span>
                    <span>{objective.title}</span>
                  </li>
                ))
              ) : (
                <li className="opacity-65">No mission objectives</li>
              )}
            </ul>
          </div>

          <dl className="grid grid-cols-3 border-b border-ui-secondary/25">
            <div className="border-r border-ui-secondary/25 px-6 py-4">
              <dt className="font-mono text-[10px] tracking-[0.16em] text-ui-text/70">
                HOSTILES
              </dt>
              <dd className="mt-1.5 text-[30px] font-bold leading-none text-hud-bone">
                {hostiles}
              </dd>
            </div>
            <div className="border-r border-ui-secondary/25 px-5 py-4">
              <dt className="font-mono text-[10px] tracking-[0.16em] text-ui-text/70">
                ARENA
              </dt>
              <dd className="mt-1.5 text-[30px] font-bold leading-none text-hud-bone">
                {(selected.arena.size / 1000).toFixed(1)} km
              </dd>
            </div>
            <div className="px-5 py-4">
              <dt className="font-mono text-[10px] tracking-[0.16em] text-ui-text/70">
                REWARD
              </dt>
              <dd className="mt-1.5 text-[30px] font-bold leading-none text-ui-primary">
                {selected.rewards.xp} XP
              </dd>
            </div>
          </dl>

          <div className="mt-auto flex flex-col gap-2 px-6 py-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ui-text/60">
              Seed {selected.arena.seed} · {selected.failConditions.length} fail{" "}
              {selected.failConditions.length === 1
                ? "condition"
                : "conditions"}
            </p>
            <MenuButton
              active
              onClick={() => {
                playMenuConfirm();
                onLaunch(selected);
              }}
            >
              Continue to loadout
            </MenuButton>
            <MenuButton
              onClick={() => {
                playMenuConfirm();
                onBack();
              }}
            >
              Back
            </MenuButton>
          </div>
        </section>
      </div>
    </MenuShell>
  );
}
