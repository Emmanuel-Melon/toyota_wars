// apps/toyota-wars/feature/game/components/game-view.tsx
"use client";

import { useCallback, useEffect } from "react";
import { COMBAT_CONFIG } from "@toyota/combat";
import { useRoamActive } from "@/store/camera-mode/camera-mode-selectors";
import {
  usePlayerActions,
  usePlayerAim,
  usePlayerGates,
} from "@/store/player/player-selectors";
import { useViewport } from "@/context/viewport-context";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { FlowTransitionVeil } from "@/feature/mission-flow/components/flow-transition-veil";
import { TutorialOverlay } from "@/feature/game/components/tutorial-overlay";
import type { GameState } from "@/feature/game/game.types";
import { MissionLaunchBridge } from "@/feature/game/components/mission-launch-bridge";
import { MissionAdvanceBridge } from "@/feature/game/components/mission-advance-bridge";
import { MissionObjectiveOverlay } from "@/feature/missions/components/mission-objective-overlay";
import { MissionObjectiveAnnounce } from "@/feature/missions/components/mission-objective-announce";
import { DroneReconPrompt } from "@/feature/drone/components/drone-recon-prompt";
import { DroneBarkBridge } from "@/feature/drone/components/drone-bark-bridge";
import { ReconMarkTracker } from "@/feature/missions/components/recon-mark-tracker";
import { useGameScreen } from "@/feature/game/hooks/use-game-screen";
import { useGameShortcuts } from "@/feature/game/hooks/use-game-shortcuts";
import { useTutorialSquadGates } from "@/store/tutorial/tutorial-gates-selectors";
import { TouchControls } from "@/feature/controls/components/touch-controls";
import { useCameraModeToggle } from "@/feature/camera/hooks/use-camera-mode-toggle";
import { useCameraTouchLook } from "@/feature/camera/hooks/use-camera-touch-look";
import {
  useCombatControl,
  useCombatHealth,
  useCombatRoster,
  useSquadOrders,
} from "@/store/combat/combat-selectors";
import { controllableUnitIds } from "@/lib/squad/player-squad";
import { RadioBridge } from "@/feature/radio/components/radio-bridge";
import { BarkBridge } from "@/feature/radio/components/bark-bridge";
import { RadioFeed } from "@/feature/radio/components/radio-feed";
import { GameScoreDirector } from "@/feature/fx/components/music-director";
import { Render } from "@/render";
import { GameScreenRouter } from "./game-screen-router";

/**
 * The "inside the providers" half of `<Game>`. Reads the combat/player
 * contexts it needs for shortcuts, resolves the active screen, and lets the
 * router pick the JSX.
 */
export function GameView({
  game,
  onSceneReady,
}: {
  game: GameState;
  onSceneReady: () => void;
}) {
  const {
    onAllyDirectiveChange,
    onAllyFormationChange,
    clearFireDesignation,
    fireDesignation,
    issueAllyHoldPosition,
    issueAllyAttack,
  } = useSquadOrders();
  const { units } = useCombatRoster();
  const { health } = useCombatHealth();
  const { controlledUnitId, playerCompanionId, requestVehicleSwitch } =
    useCombatControl();
  const { designateFireFromAim } = usePlayerActions();
  const { aimMode, getCurrentTargetId } = usePlayerAim();
  const { paused, destroyed } = usePlayerGates();
  const { canCommand, canFormation, reportCommand, reportFormation } =
    useTutorialSquadGates();
  const { isMobile, isPortrait, isTouch } = useViewport();
  const roamActive = useRoamActive();
  const flow = useMissionFlow();

  const handleAttack = useCallback(() => {
    issueAllyAttack(
      fireDesignation?.targetId ?? getCurrentTargetId() ?? undefined,
    );
    reportCommand();
  }, [
    fireDesignation?.targetId,
    getCurrentTargetId,
    issueAllyAttack,
    reportCommand,
  ]);

  const handleHoldPosition = useCallback(() => {
    issueAllyHoldPosition();
    reportCommand();
  }, [issueAllyHoldPosition, reportCommand]);

  const handleDirective = useCallback(
    (directive: Parameters<typeof onAllyDirectiveChange>[0]) => {
      onAllyDirectiveChange(directive);
      reportCommand();
    },
    [onAllyDirectiveChange, reportCommand],
  );

  const handleFormation = useCallback(
    (formation: Parameters<typeof onAllyFormationChange>[0]) => {
      onAllyFormationChange(formation);
      reportFormation();
    },
    [onAllyFormationChange, reportFormation],
  );

  const handleDesignateFire = useCallback(
    (group: Parameters<typeof designateFireFromAim>[0]) => {
      designateFireFromAim(group);
      reportCommand();
    },
    [designateFireFromAim, reportCommand],
  );

  const handleClearDesignation = useCallback(() => {
    clearFireDesignation();
    reportCommand();
  }, [clearFireDesignation, reportCommand]);

  const handleSwitchVehicle = useCallback(() => {
    requestVehicleSwitch("cycle");
  }, [requestVehicleSwitch]);

  const handleReturnVehicle = useCallback(() => {
    requestVehicleSwitch("return");
  }, [requestVehicleSwitch]);

  const hasSwitchTarget = controllableUnitIds(
    controlledUnitId,
    playerCompanionId,
    units,
  ).some((id) => {
    if (id === controlledUnitId) return false;
    const unit = units.find((candidate) => candidate.id === id);
    return (health[id] ?? unit?.maxHealth ?? COMBAT_CONFIG.MAX_HEALTH) > 0;
  });
  const vehicleSwitchGates =
    game.graphicsReady &&
    game.hasActiveRound &&
    flow.phase === "gameplay" &&
    !paused &&
    !destroyed &&
    !roamActive;
  const canReturnVehicle =
    vehicleSwitchGates &&
    playerCompanionId !== null &&
    controlledUnitId !== COMBAT_CONFIG.PLAYER_ID &&
    (health[playerCompanionId] ?? 0) > 0;
  const canSwitchVehicle = vehicleSwitchGates && hasSwitchTarget;

  const screen = useGameScreen(game.mode, flow);

  useGameShortcuts({
    disabled:
      !game.graphicsReady ||
      flow.phase !== "gameplay" ||
      screen.kind === "failing",
    hasActiveRound: game.hasActiveRound,
    canCommand,
    canFormation,
    canSwitchVehicle,
    canReturnVehicle,
    onModeChange: game.setMode,
    onAttack: handleAttack,
    onHoldPosition: handleHoldPosition,
    onDirective: handleDirective,
    onFormation: handleFormation,
    onDesignateFire: handleDesignateFire,
    onClearDesignation: handleClearDesignation,
    onSwitchVehicle: handleSwitchVehicle,
    onReturnVehicle: handleReturnVehicle,
  });
  useCameraModeToggle("KeyV");

  const radioActive = game.hasActiveRound && screen.kind === "playing";
  const introCutsceneDone = !flow.sequenceId || flow.phase === "gameplay";
  const showRadioUi = radioActive && introCutsceneDone && !roamActive;
  // Keep the paused battle rendered behind the pause menu.
  const pauseMenuOpen = game.hasActiveRound && screen.kind === "main-menu";
  const rotateGateActive =
    isMobile && isPortrait && game.mode === "playing" && game.graphicsReady;
  const sceneActive =
    pauseMenuOpen ||
    screen.kind === "playing" ||
    screen.kind === "failing" ||
    screen.kind === "mission-result" ||
    screen.kind === "game-over";

  useEffect(() => {
    perfMetrics.resetStats();
  }, [screen.kind, sceneActive, game.round, flow.phase]);

  useEffect(() => {
    if (!sceneActive) onSceneReady();
  }, [sceneActive, onSceneReady]);

  useCameraTouchLook({
    targetRef: game.shellRef,
    enabled:
      isMobile &&
      isTouch &&
      screen.kind === "playing" &&
      flow.phase === "gameplay" &&
      game.graphicsReady &&
      !isPortrait &&
      aimMode === "auto" &&
      !paused &&
      !destroyed,
  });

  return (
    <>
      <GameScoreDirector
        screen={screen}
        game={game}
        flow={flow}
        uiBlocked={rotateGateActive}
      />
      {sceneActive ? <Render onSceneReady={onSceneReady} /> : null}
      <MissionLaunchBridge game={game} />
      <MissionAdvanceBridge game={game} />
      <MissionObjectiveAnnounce
        hidden={screen.kind !== "playing"}
        armed={introCutsceneDone}
      />
      <MissionObjectiveOverlay hidden={screen.kind !== "playing"} />
      <DroneReconPrompt hidden={screen.kind !== "playing"} />
      <DroneBarkBridge hidden={screen.kind !== "playing"} round={game.round} />
      <ReconMarkTracker
        hidden={
          screen.kind !== "playing" || flow.phase !== "gameplay" || roamActive
        }
      />
      <RadioBridge
        active={radioActive}
        round={game.round}
        tutorialActive={game.tutorialActive}
        tutorialStep={game.tutorialStep}
        canTransmitBriefing={introCutsceneDone}
      />
      <BarkBridge active={radioActive} round={game.round} />
      <GameScreenRouter screen={screen} game={game} flow={flow} />
      <FlowTransitionVeil active={screen.kind === "playing"} />
      {showRadioUi && <RadioFeed />}
      {isMobile &&
        screen.kind === "playing" &&
        flow.phase === "gameplay" &&
        !roamActive && <TouchControls game={game} />}
      {game.tutorialActive &&
        game.hasActiveRound &&
        screen.kind === "playing" &&
        flow.phase === "gameplay" && <TutorialOverlay game={game} />}
    </>
  );
}
