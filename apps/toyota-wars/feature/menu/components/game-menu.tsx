"use client";

import { useEffect, useState } from "react";

import { VehiclePreview } from "@/feature/menu/components/weapon-preview";
import {
  MenuActions,
  MenuButton,
  MenuHeading,
  MenuHint,
  MenuKey,
  MenuPanel,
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
import { playMenuConfirm, playMenuNavigate, preloadMenuSfx } from "@/lib/audio/menu-sfx";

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
  fadeIn = false,
  onPlay,
  onNewGame,
  onHowToPlay,
  onOpenSettings,
  onBack,
}: {
  mode: GameMenuMode;
  canResume: boolean;
  fadeIn?: boolean;
  onPlay: () => void;
  onNewGame: () => void;
  onHowToPlay: () => void;
  onOpenSettings: () => void;
  onBack: () => void;
}) {
  useEffect(() => {
    preloadMenuSfx();
  }, []);

  if (mode === "menu") {
    return (
      <MenuShell
        label="Main menu"
        align="corner"
        fadeIn={fadeIn}
        status={
          <MenuStatusBar items={["UAV link", "Kordara theatre", "Command"]}>
            <MenuKey keys="Tab">Navigate</MenuKey>
            <MenuKey keys="Enter">Select</MenuKey>
          </MenuStatusBar>
        }
      >
        <MenuPanel>
          <MenuHeading kicker="Command" title="Toyota Wars" />
          <MenuActions stretch>
            {canResume && (
              <MenuButton
                active
                onClick={() => {
                  playMenuConfirm();
                  onPlay();
                }}
              >
                Resume
              </MenuButton>
            )}
            <MenuButton
              active={!canResume}
              onClick={() => {
                playMenuConfirm();
                onNewGame();
              }}
            >
              New Game
            </MenuButton>
            <MenuButton
              onClick={() => {
                playMenuConfirm();
                onHowToPlay();
              }}
            >
              How to Play
            </MenuButton>
            <MenuButton
              onClick={() => {
                playMenuConfirm();
                onOpenSettings();
              }}
            >
              Settings
            </MenuButton>
          </MenuActions>
          {canResume && <MenuHint>Esc — resume operation</MenuHint>}
        </MenuPanel>
      </MenuShell>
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

export function NewGameMenu({
  onCampaign,
  onSurvival,
  onBack,
}: {
  onCampaign: () => void;
  onSurvival: () => void;
  onBack: () => void;
}) {
  return (
    <MenuShell label="New game mode selection">
      <MenuHeading
        kicker="New Game"
        title="Choose Mode"
        subtitle="Pick Campaign or Survival"
        small
      />
      <div
        className="grid grid-cols-2 gap-3 max-[599px]:grid-cols-1"
        role="group"
        aria-label="Choose game mode"
      >
        <button
          type="button"
          data-active="true"
          className={cn(shellStyles.card, "flex min-h-[170px] flex-col p-4")}
          onClick={() => {
            playMenuConfirm();
            onCampaign();
          }}
        >
          <span className="text-[11px] font-semibold tracking-[0.22em] opacity-80">
            01
          </span>
          <span className="mt-6 text-[20px] font-semibold uppercase tracking-[0.06em]">
            Campaign
          </span>
          <span className="mt-2 text-[11px] leading-[1.6] opacity-75">
            Play authored missions and objectives.
          </span>
        </button>
        <button
          type="button"
          data-active="false"
          className={cn(shellStyles.card, "flex min-h-[170px] flex-col p-4")}
          onClick={() => {
            playMenuConfirm();
            onSurvival();
          }}
        >
          <span className="text-[11px] font-semibold tracking-[0.22em] opacity-80">
            02
          </span>
          <span className="mt-6 text-[20px] font-semibold uppercase tracking-[0.06em]">
            Survival
          </span>
          <span className="mt-2 text-[11px] leading-[1.6] opacity-75">
            Hold the line against endless waves.
          </span>
        </button>
      </div>
      <MenuActions row>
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
