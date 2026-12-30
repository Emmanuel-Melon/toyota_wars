"use client";

import { useEffect, useMemo, useState } from "react";

import { VehiclePreview } from "@/feature/menu/components/weapon-preview";
import {
  MenuActions,
  MenuButton,
  MenuHeading,
  MenuKey,
  MenuShell,
  MenuStatusBar,
  StatBar,
} from "@/feature/menu/components/menu-parts";
import { WEAPONS, type Team, type WeaponConfig } from "@toyota/combat";
import {
  PLAYER_SELECTABLE_VEHICLE_MODEL_IDS,
  VEHICLE_MODELS,
  VEHICLE_PLATFORMS,
  resolveVehicleLoadout,
} from "@/lib/vehicles/vehicle.config";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";
import { cn } from "@/lib/utils";
import {
  playMenuConfirm,
  playMenuNavigate,
  preloadMenuSfx,
} from "@/lib/audio/menu-sfx";

import shellStyles from "./menu-shell.module.css";

export type GameMenuMode = "menu" | "settings";

const CONTROL_TH_CLASS =
  "w-[120px] py-[10px] pr-4 align-top text-left font-mono text-[11px] font-semibold uppercase leading-[1.6] tracking-[0.18em] opacity-70";
const CONTROL_TD_CLASS =
  "py-[10px] text-left font-mono text-[12px] leading-[1.7] tracking-[0.08em]";
const CONTROL_KEY_CLASS =
  "mx-[4px] my-0.5 inline-block min-w-5 rounded-[3px] border border-ui-secondary/50 px-1.5 py-0.5 text-center font-mono text-[11px]";

type VehicleStat = {
  label: string;
  value: string;
  fill: number;
};

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

function getWeaponStats(weapon: WeaponConfig): VehicleStat[] {
  const rateOfFire = 1 / weapon.cooldown;

  return [
    {
      label: "Damage",
      value: String(weapon.projectile.damage),
      fill: clamp01(weapon.projectile.damage / 50),
    },
    {
      label: "Rate",
      value: `${rateOfFire.toFixed(1)}/s`,
      fill: clamp01(rateOfFire / 4.5),
    },
    {
      label: "Range",
      value: `${weapon.preferredRange}m`,
      fill: clamp01(weapon.preferredRange / 450),
    },
    {
      label: "Ammo",
      value: `${weapon.ammoCost}/shot`,
      fill: clamp01(weapon.ammoCost / 3),
    },
    {
      label: "Spread",
      value: weapon.spread.toFixed(3),
      fill: clamp01(1 - weapon.spread / 0.03),
    },
    {
      label: "Recoil",
      value: weapon.recoil.toFixed(1),
      fill: clamp01(1 - weapon.recoil / 6),
    },
  ];
}

export function GameMenu({
  mode,
  canResume,
  canContinue = false,
  fadeIn = false,
  onPlay,
  onContinue,
  onNewGame,
  onSurvival,
  onHowToPlay,
  onOpenSettings,
  onBack,
}: {
  mode: GameMenuMode;
  canResume: boolean;
  canContinue?: boolean;
  fadeIn?: boolean;
  onPlay: () => void;
  onContinue?: () => void;
  onNewGame: () => void;
  onSurvival: () => void;
  onHowToPlay: () => void;
  onOpenSettings: () => void;
  onBack: () => void;
}) {
  useEffect(() => {
    preloadMenuSfx();
  }, []);

  const menuItems = useMemo(
    () => [
      ...(canResume
        ? [{ id: "resume", label: "Resume", action: onPlay }]
        : canContinue && onContinue
          ? [{ id: "continue", label: "Continue", action: onContinue }]
          : []),
      { id: "new-game", label: "New Game", action: onNewGame },
      { id: "survival", label: "Survival", action: onSurvival },
      { id: "how-to-play", label: "How To Play", action: onHowToPlay },
      { id: "settings", label: "Settings", action: onOpenSettings },
    ],
    [
      canContinue,
      canResume,
      onContinue,
      onHowToPlay,
      onNewGame,
      onOpenSettings,
      onPlay,
      onSurvival,
    ],
  );
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    setActiveIndex(0);
  }, [canContinue, canResume, mode]);

  useEffect(() => {
    if (mode !== "menu") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") {
        event.preventDefault();
        playMenuNavigate();
        setActiveIndex((prev) => (prev + 1) % menuItems.length);
      } else if (
        event.key === "ArrowUp" ||
        event.key === "w" ||
        event.key === "W"
      ) {
        event.preventDefault();
        playMenuNavigate();
        setActiveIndex(
          (prev) => (prev - 1 + menuItems.length) % menuItems.length,
        );
      } else if (event.key === "Enter" || event.key === " ") {
        const current = menuItems[activeIndex];
        if (!current) return;
        event.preventDefault();
        playMenuConfirm();
        current.action();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, menuItems, mode]);

  if (mode === "menu") {
    return (
      <div
        className={cn(
          shellStyles.heroOverlay,
          canResume && shellStyles.heroOverlayPaused,
          fadeIn && shellStyles.fadeIn,
          "absolute inset-0 z-10 flex flex-col justify-between overflow-y-auto px-8 py-10 min-[920px]:px-[68px] min-[920px]:py-[56px]",
        )}
        role="dialog"
        aria-modal="true"
        aria-label="Main menu"
      >
        <div className={cn(shellStyles.panel, "max-w-[540px] text-left")}>
          <h1
            className={cn(
              shellStyles.heroTitle,
              "font-sans text-[clamp(48px,6.4vw,84px)] font-bold uppercase leading-[0.94] tracking-[0.04em]",
            )}
          >
            Toyota Wars
          </h1>

          <nav
            className="mt-14 flex flex-col items-start gap-3 min-[920px]:mt-20 min-[920px]:gap-4"
            aria-label="Main navigation"
          >
            {menuItems.map((item, index) => {
              const isActive = index === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-active={isActive}
                  className={shellStyles.heroNavItem}
                  onMouseEnter={() => {
                    if (activeIndex !== index) {
                      playMenuNavigate();
                      setActiveIndex(index);
                    }
                  }}
                  onFocus={() => setActiveIndex(index)}
                  onClick={() => {
                    playMenuConfirm();
                    item.action();
                  }}
                >
                  <span aria-hidden="true" className={shellStyles.heroChevron}>
                    <svg
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-5 w-5"
                    >
                      <path d="M4 4.5L9.5 10L4 15.5" />
                      <path d="M10.5 4.5L16 10L10.5 15.5" />
                    </svg>
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-8 flex items-center justify-between font-mono text-[11px] tracking-[0.14em] text-hud-bone/55">
          <span>{canResume ? "Esc — Resume operation" : ""}</span>
        </div>
      </div>
    );
  }

  return (
    <MenuShell label="Settings">
      <MenuHeading kicker="Settings" title="Controls" small />
      <table className="mt-3 w-full border-collapse">
        <tbody>
          <tr>
            <th className={CONTROL_TH_CLASS}>Drive</th>
            <td className={CONTROL_TD_CLASS}>
              <kbd className={CONTROL_KEY_CLASS}>W</kbd>
              <kbd className={CONTROL_KEY_CLASS}>S</kbd> or{" "}
              <kbd className={CONTROL_KEY_CLASS}>Arrows</kbd>
            </td>
          </tr>
          <tr>
            <th className={CONTROL_TH_CLASS}>Steer</th>
            <td className={CONTROL_TD_CLASS}>
              <kbd className={CONTROL_KEY_CLASS}>A</kbd>
              <kbd className={CONTROL_KEY_CLASS}>D</kbd> or{" "}
              <kbd className={CONTROL_KEY_CLASS}>Arrows</kbd>
            </td>
          </tr>
          <tr>
            <th className={CONTROL_TH_CLASS}>Fire</th>
            <td className={CONTROL_TD_CLASS}>
              Hold <kbd className={CONTROL_KEY_CLASS}>Space</kbd>
            </td>
          </tr>
          <tr>
            <th className={CONTROL_TH_CLASS}>Aim</th>
            <td className={CONTROL_TD_CLASS}>
              Mouse or <kbd className={CONTROL_KEY_CLASS}>I</kbd>
              <kbd className={CONTROL_KEY_CLASS}>J</kbd>
              <kbd className={CONTROL_KEY_CLASS}>K</kbd>
              <kbd className={CONTROL_KEY_CLASS}>L</kbd>
            </td>
          </tr>
          <tr>
            <th className={CONTROL_TH_CLASS}>Camera</th>
            <td className={CONTROL_TD_CLASS}>
              <kbd className={CONTROL_KEY_CLASS}>V</kbd> to cycle chase / drone
              / roam
            </td>
          </tr>
          <tr>
            <th className={CONTROL_TH_CLASS}>Drone roam</th>
            <td className={CONTROL_TD_CLASS}>
              <kbd className={CONTROL_KEY_CLASS}>W</kbd>
              <kbd className={CONTROL_KEY_CLASS}>A</kbd>
              <kbd className={CONTROL_KEY_CLASS}>S</kbd>
              <kbd className={CONTROL_KEY_CLASS}>D</kbd> move ·{" "}
              <kbd className={CONTROL_KEY_CLASS}>Q</kbd>
              <kbd className={CONTROL_KEY_CLASS}>E</kbd> altitude
            </td>
          </tr>
        </tbody>
      </table>
      <MenuActions>
        <MenuButton
          onClick={() => {
            playMenuConfirm();
            onBack();
          }}
        >
          Back
        </MenuButton>
      </MenuActions>
    </MenuShell>
  );
}

export function SurvivalMenu({ onBack }: { onBack: () => void }) {
  return (
    <MenuShell label="Survival mode">
      <MenuHeading
        kicker="Survival"
        title="Coming Soon"
        subtitle="Wave-based survival is in development"
        small
      />
      <div className="border border-ui-secondary/30 bg-ui-panel/45 p-[18px] text-left font-mono text-[12px] leading-[1.7] tracking-[0.04em] opacity-85">
        <p>
          Survival mode will challenge you to hold the line against escalating
          waves.
        </p>
        <p className="mt-3">This mode is currently a placeholder.</p>
      </div>
      <MenuActions row>
        <MenuButton
          active
          onClick={() => {
            playMenuConfirm();
            onBack();
          }}
        >
          Back
        </MenuButton>
      </MenuActions>
    </MenuShell>
  );
}

export function VehicleSelectMenu({
  loadout,
  onConfirm,
  onBack,
}: {
  loadout: VehicleLoadout;
  onConfirm: (loadout: VehicleLoadout) => void;
  onBack: () => void;
}) {
  const initialIndex = Math.max(
    0,
    PLAYER_SELECTABLE_VEHICLE_MODEL_IDS.indexOf(loadout.model),
  );
  const [index, setIndex] = useState(initialIndex);
  const vehicleCount = PLAYER_SELECTABLE_VEHICLE_MODEL_IDS.length;
  const selected = PLAYER_SELECTABLE_VEHICLE_MODEL_IDS[index];
  const selectedModel = VEHICLE_MODELS[selected];
  const chosen = resolveVehicleLoadout({ model: selected });
  const selectedWeapon = WEAPONS[selectedModel.weapon];
  const selectedPlatform = VEHICLE_PLATFORMS[selectedModel.platform];
  const stats = getWeaponStats(selectedWeapon);
  const unitNumber = String(index + 1).padStart(2, "0");

  useEffect(() => {
    preloadMenuSfx();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const direction = event.key === "ArrowRight" ? 1 : -1;
      setIndex((current) => {
        const next = (current + direction + vehicleCount) % vehicleCount;
        if (next !== current) playMenuNavigate();
        return next;
      });
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [vehicleCount]);

  return (
    <MenuShell
      label="Vehicle selection"
      width="map"
      status={
        <MenuStatusBar
          items={[
            "Campaign",
            "Choose vehicle",
            `Motor pool · ${vehicleCount} vehicles`,
          ]}
        >
          <MenuKey keys="← →">Browse</MenuKey>
        </MenuStatusBar>
      }
    >
      <h1 className="sr-only">Choose vehicle</h1>
      <div className="sr-only" aria-live="polite">
        {`Selected vehicle: ${selectedModel.label}`}
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_minmax(300px,400px)] gap-6 text-left max-[919px]:gap-4 max-[699px]:grid-cols-1">
        <section
          aria-label={`${selectedModel.label} preview`}
          className={cn(
            shellStyles.preview,
            "relative h-[min(720px,calc(100dvh-112px))] min-h-[240px] overflow-hidden max-[699px]:h-[320px]",
          )}
        >
          <VehiclePreview model={selectedModel} />
          <span className={cn(shellStyles.corner, shellStyles.topLeft)} />
          <span className={cn(shellStyles.corner, shellStyles.topRight)} />
          <span className={cn(shellStyles.corner, shellStyles.bottomLeft)} />
          <span className={cn(shellStyles.corner, shellStyles.bottomRight)} />
          <span
            aria-hidden="true"
            className="absolute right-12 top-4 font-mono text-[13px] font-medium tracking-[0.4em] text-ui-text/25"
          >
            MOTOR POOL
          </span>

          <div
            className="absolute inset-x-12 bottom-12 grid grid-cols-3 gap-2.5 max-[919px]:inset-x-4 max-[919px]:bottom-4 max-[919px]:gap-1.5"
            role="group"
            aria-label="Choose vehicle"
          >
            {PLAYER_SELECTABLE_VEHICLE_MODEL_IDS.map((id, optionIndex) => {
              const model = VEHICLE_MODELS[id];
              const active = id === selected;

              return (
                <button
                  key={id}
                  type="button"
                  data-active={active}
                  className={cn(
                    shellStyles.card,
                    "grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5 p-[10px_12px] max-[919px]:gap-x-1.5 max-[919px]:p-2",
                  )}
                  aria-pressed={active}
                  onClick={() => {
                    setIndex((current) => {
                      if (optionIndex !== current) playMenuNavigate();
                      return optionIndex;
                    });
                  }}
                >
                  <span className="row-span-2 font-mono text-[13px] font-bold leading-none tracking-[0.1em] opacity-55">
                    {String(optionIndex + 1).padStart(2, "0")}
                  </span>
                  <span className="font-mono text-[13px] font-bold uppercase leading-none tracking-[0.08em] max-[919px]:text-[11px]">
                    {model.label}
                  </span>
                  <span className="col-start-2 font-mono text-[9px] font-semibold uppercase leading-none tracking-[0.2em] opacity-65">
                    {model.platform}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section
          aria-label="Selected vehicle"
          className="flex max-h-[min(720px,calc(100dvh-112px))] flex-col overflow-y-auto border border-ui-secondary/40 bg-ui-panel/90 max-[699px]:max-h-none"
        >
          <div className="border-b border-ui-secondary/25 px-6 py-5">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-ui-primary">
              Unit {unitNumber} · {selectedPlatform.id}
            </div>
            <div className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.16em] text-ui-text/70">
              {selectedWeapon.label} · {selectedWeapon.mechanism}
            </div>
            <h2 className="mt-2.5 text-[42px] font-bold uppercase leading-[0.92] tracking-[0.02em] text-hud-bone">
              {selectedModel.label}
            </h2>
            <p className="mt-3.5 font-mono text-[13px] leading-[1.6] text-ui-text">
              {selectedModel.description}
            </p>
          </div>

          <div className="border-b border-ui-secondary/25 px-6 py-4">
            <h3 className="font-mono text-[10px] font-semibold uppercase tracking-[0.2em] text-ui-text/70">
              Weapon
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-x-5 gap-y-3">
              {stats.map((stat) => (
                <StatBar key={stat.label} {...stat} />
              ))}
            </div>
          </div>

          <dl className="grid grid-cols-2 border-b border-ui-secondary/25">
            <div className="border-r border-ui-secondary/25 px-6 py-4">
              <dt className="font-mono text-[10px] tracking-[0.16em] text-ui-text/70">
                MOBILITY
              </dt>
              <dd className="mt-1.5 text-[30px] font-bold leading-none text-hud-bone">
                {Math.round(selectedPlatform.mobility * 100)}%
              </dd>
            </div>
            <div className="px-5 py-4">
              <dt className="font-mono text-[10px] tracking-[0.16em] text-ui-text/70">
                FRONTLINE
              </dt>
              <dd className="mt-1.5 text-[30px] font-bold leading-none text-ui-primary">
                {Math.round(selectedPlatform.frontlineDurability * 100)}%
              </dd>
            </div>
          </dl>

          <div className="mt-auto flex flex-col gap-2 px-6 py-5">
            <MenuButton
              active
              onClick={() => {
                playMenuConfirm();
                onConfirm(chosen);
              }}
            >
              Deploy {selectedModel.label}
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

export function GameOverMenu({
  winner,
  onReplay,
}: {
  winner: Team;
  onReplay: () => void;
}) {
  const allyWon = winner === "ally";

  return (
    <MenuShell label={allyWon ? "Victory" : "Defeat"}>
      <MenuHeading
        kicker={allyWon ? "Victory" : "Defeat"}
        title={allyWon ? "Allies Win" : "Enemies Win"}
        subtitle={allyWon ? "Enemy fleet destroyed" : "Allied fleet destroyed"}
        small
      />
      <MenuActions>
        <MenuButton
          active
          onClick={() => {
            playMenuConfirm();
            onReplay();
          }}
        >
          Replay
        </MenuButton>
      </MenuActions>
    </MenuShell>
  );
}
