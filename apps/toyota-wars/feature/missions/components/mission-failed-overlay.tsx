// apps/toyota-wars/feature/missions/components/mission-failed-overlay.tsx
"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import {
  FAILURE_ACTIONS_DELAY_SEC,
  FAILURE_EARLY_SKIP_SEC,
  FAILURE_HEADLINE_DELAY_SEC,
  getFailureState,
  resetFailureSequence,
  useFailureSequence,
  type FailureReason,
} from "@/lib/game/failure-sequence";
import { useMission } from "@/store/missions/mission-selectors";
import { useMissionSession } from "@/feature/missions/components/mission-session";
import { MenuActions, MenuButton } from "@/feature/menu/components/menu-parts";
import type { GameState } from "@/feature/game/game.types";

function headlineFor(reason: FailureReason): {
  kicker: string;
  title: string;
} {
  switch (reason) {
    case "convoy-escaped":
      return { kicker: "MISSION FAILED", title: "CONVOY ESCAPED" };
    case "vehicle-destroyed":
      return { kicker: "KIA // HULL LOST", title: "VEHICLE DESTROYED" };
    default:
      return { kicker: "OPERATION TERMINATED", title: "MISSION FAILED" };
  }
}

/**
 * Phased transparent "Wasted / Mission Failed" HUD rendered directly over the
 * live slow-motion orbiting 3D scene:
 * - 0.0s – 0.5s: Clear viewport for full focus on the explosion/wreck.
 * - 0.5s: Fade in dynamic headline + objective checklist.
 * - 1.8s: Fade in RETRY / MENU buttons.
 * - Early skip: Pressing `R` or `Space` after 0.5s immediately restarts.
 */
export function MissionFailedOverlay({ game }: { game: GameState }) {
  const { returnToMenu } = useMissionSession();
  const { mission, result, objectives } = useMission();
  const failure = useFailureSequence();

  const [showHeadline, setShowHeadline] = useState(false);
  const [showActions, setShowActions] = useState(false);

  const handleRetry = useCallback(() => {
    resetFailureSequence();
    game.restartRound(mission?.id ?? null);
  }, [game, mission?.id]);

  const handleExit = useCallback(() => {
    resetFailureSequence();
    returnToMenu();
    game.clearPendingMission();
    game.setHasActiveRound(false);
    game.setMode("menu");
  }, [game, returnToMenu]);

  // Drive phased reveals off the unscaled `deathTimer` (rawDelta)
  useEffect(() => {
    setShowHeadline(false);
    setShowActions(false);

    let rafId = 0;
    const poll = () => {
      const t = getFailureState().deathTimer;
      if (t >= FAILURE_HEADLINE_DELAY_SEC) {
        setShowHeadline(true);
      }
      if (t >= FAILURE_ACTIONS_DELAY_SEC) {
        setShowActions(true);
        return;
      }
      rafId = requestAnimationFrame(poll);
    };
    rafId = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(rafId);
  }, [failure.sequenceId]);

  // Early skip: R or Space immediately restarts once deathTimer > 0.5s
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.code !== "KeyR" && event.code !== "Space") return;
      if (getFailureState().deathTimer <= FAILURE_EARLY_SKIP_SEC) return;
      event.preventDefault();
      handleRetry();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRetry]);

  const { kicker, title } = headlineFor(failure.reason);
  const objectiveRows = (result?.objectives ?? objectives).filter(
    (obj) => !obj.hidden,
  );

  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center px-6",
        showActions && "cursor-default",
      )}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      {/* Soft radial edge vignette that preserves the live orbiting 3D scene */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at center, rgba(10, 10, 8, 0.08) 28%, rgba(8, 8, 7, 0.68) 100%)",
        }}
      />

      <div className="relative z-[1] flex w-full max-w-[540px] flex-col items-center text-center">
        {/* Phase 1 (0.5s): Dynamic headline + failed objective checklist */}
        <div
          className={cn(
            "w-full transition-all duration-700 ease-out",
            showHeadline
              ? "translate-y-0 opacity-100"
              : "translate-y-3 opacity-0",
          )}
        >
          <div
            className="font-mono text-[11px] font-semibold uppercase tracking-[0.26em] text-hud-danger"
            style={{ textShadow: "0 1px 6px rgba(0, 0, 0, 0.9)" }}
          >
            {`// ${kicker}`}
          </div>
          <h1
            className="mt-2 font-sans text-[clamp(40px,7vw,76px)] font-bold uppercase leading-[0.9] tracking-[0.04em] text-hud-ink"
            style={{ textShadow: "0 2px 18px rgba(0, 0, 0, 0.95)" }}
          >
            {title}
          </h1>
          {mission ? (
            <div
              className="mt-2 font-mono text-[11px] uppercase tracking-[0.2em] text-hud-muted"
              style={{ textShadow: "0 1px 4px rgba(0, 0, 0, 0.85)" }}
            >
              {mission.title}
            </div>
          ) : null}

          <div
            aria-hidden="true"
            className="mx-auto my-5 h-px w-48"
            style={{
              background:
                "linear-gradient(90deg, transparent, rgba(229, 83, 75, 0.7), transparent)",
            }}
          />

          {objectiveRows.length > 0 ? (
            <ul className="mx-auto m-0 flex max-w-[440px] list-none flex-col gap-1.5 rounded-[2px] border border-hud-hairline/40 bg-[rgb(14_15_12_/_0.52)] px-4 py-3 font-mono text-[11px] leading-[1.45] tracking-[0.06em] backdrop-blur-[4px]">
              {objectiveRows.map((objective) => {
                const failed = objective.status === "failed";
                const done = objective.status === "complete";
                return (
                  <li
                    key={objective.id}
                    className={cn(
                      "flex items-center justify-between gap-4 text-left",
                      failed && "text-[#f28b82]",
                      done && "text-[#b8d8a0] opacity-75",
                      !failed && !done && "text-hud-ink/75",
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "inline-block h-1.5 w-1.5 rotate-45",
                          failed
                            ? "bg-hud-danger"
                            : done
                              ? "bg-[#b8d8a0]"
                              : "bg-hud-ink/40",
                        )}
                      />
                      {objective.title}
                    </span>
                    <span className="shrink-0 uppercase opacity-90">
                      {failed ? "FAILED" : done ? "DONE" : "INCOMPLETE"}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        {/* Phase 2 (1.8s): RETRY and MENU controls */}
        <div
          className={cn(
            "w-full transition-all duration-500 ease-out",
            showActions
              ? "pointer-events-auto translate-y-0 opacity-100"
              : "pointer-events-none translate-y-2 opacity-0",
          )}
        >
          <MenuActions row>
            <MenuButton active onClick={handleRetry}>
              Retry
            </MenuButton>
            <MenuButton onClick={handleExit}>Menu</MenuButton>
          </MenuActions>
          <div
            className="mt-4 flex items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-hud-muted"
            style={{ textShadow: "0 1px 4px rgba(0, 0, 0, 0.9)" }}
          >
            <span className="hud-keycap">R</span>
            <span>or</span>
            <span className="hud-keycap">SPACE</span>
            <span>to restart</span>
          </div>
        </div>
      </div>
    </div>
  );
}
