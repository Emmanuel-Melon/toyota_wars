"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  advanceCampaignSave,
  campaignRepository,
  createCampaignSave,
  type CampaignSave,
} from "@/lib/campaign/campaign-progress";
import {
  firstCampaignMissionId,
  getMission,
  getMissionPlayerLoadout,
  resolveDevMissionParam,
  resolveDevVehicleParam,
  tutorialMissionId,
} from "@/lib/missions/missions.registry";
import { DEFAULT_PLAYER_LOADOUT } from "@/lib/vehicles/vehicle.config";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";
import { TUTORIAL_STEP_COUNT } from "../tutorial/tutorial-steps";
import { resetFailureSequence } from "@/lib/game/failure-sequence";
import type { GameMode, GameState } from "../game.types";

const MIN_LOADING_MS = 600;
const useIsoLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Owns all game-shell UI state and transitions. */
export function useGameState(): GameState {
  const shellRef = useRef<HTMLElement>(null);
  const [mode, setMode] = useState<GameMode>("menu");
  const [round, setRound] = useState(0);
  const [playerLoadout, setPlayerLoadout] = useState<VehicleLoadout>(
    DEFAULT_PLAYER_LOADOUT,
  );
  const [pendingMissionId, setPendingMissionId] = useState<string | null>(null);
  const [hasActiveRound, setHasActiveRound] = useState(false);
  const [savedCampaign, setSavedCampaign] = useState<CampaignSave | null>(null);
  const [tutorialActive, setTutorialActive] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [readyRound, setReadyRound] = useState<number | null>(null);
  const loadStartedAtRef = useRef(Date.now());
  const readyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const currentRoundRef = useRef(round);
  const didBootstrapUrlRef = useRef(false);

  useIsoLayoutEffect(() => {
    currentRoundRef.current = round;
    loadStartedAtRef.current = Date.now();
    if (readyTimerRef.current) clearTimeout(readyTimerRef.current);
    readyTimerRef.current = null;
  }, [round]);

  useEffect(
    () => () => {
      if (readyTimerRef.current) clearTimeout(readyTimerRef.current);
    },
    [],
  );

  const markGraphicsReady = useCallback(() => {
    if (round !== currentRoundRef.current || readyTimerRef.current) return;
    const remaining = Math.max(
      0,
      MIN_LOADING_MS - (Date.now() - loadStartedAtRef.current),
    );
    readyTimerRef.current = setTimeout(() => {
      readyTimerRef.current = null;
      if (round === currentRoundRef.current) setReadyRound(round);
    }, remaining);
  }, [round]);

  const launchMission = useCallback(
    (
      missionId: string,
      options?: { tutorial?: boolean; loadout?: VehicleLoadout },
    ) => {
      resetFailureSequence();
      const tutorial = options?.tutorial ?? missionId === tutorialMissionId();
      setPlayerLoadout(options?.loadout ?? getMissionPlayerLoadout(missionId));
      setPendingMissionId(missionId);
      setHasActiveRound(false);
      setTutorialActive(tutorial);
      setTutorialStep(0);
      setRound((current) => current + 1);
      setMode("playing");
    },
    [],
  );

  // Hydrate persisted campaign state and honor dev URL overrides (?mission=...&vehicle=...)
  useEffect(() => {
    setSavedCampaign(campaignRepository.load());

    if (didBootstrapUrlRef.current || typeof window === "undefined") return;
    didBootstrapUrlRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const rawMission = params.get("mission");
    if (!rawMission) return;

    const mission = resolveDevMissionParam(rawMission);
    if (!mission) {
      console.warn(`[dev] Unknown ?mission=${rawMission}`);
      return;
    }

    const loadout = resolveDevVehicleParam(params.get("vehicle"));
    launchMission(mission.id, { loadout });
  }, [launchMission]);

  const startNewCampaign = useCallback(() => {
    const firstId = firstCampaignMissionId();
    campaignRepository.clear();
    campaignRepository.save(createCampaignSave(firstId));
    setSavedCampaign(campaignRepository.load());
    launchMission(firstId, { tutorial: false });
  }, [launchMission]);

  const continueCampaign = useCallback(() => {
    const save = campaignRepository.load() ?? savedCampaign;
    if (save && getMission(save.currentMissionId)) {
      launchMission(save.currentMissionId, { tutorial: false });
      return;
    }
    startNewCampaign();
  }, [launchMission, savedCampaign, startNewCampaign]);

  const recordMissionComplete = useCallback(
    (completedMissionId: string, nextMissionId: string | null) => {
      const current = campaignRepository.load() ?? savedCampaign;
      const updated = advanceCampaignSave(
        current,
        completedMissionId,
        nextMissionId,
      );
      campaignRepository.save(updated);
      setSavedCampaign(campaignRepository.load());
    },
    [savedCampaign],
  );

  const openSurvival = useCallback(() => {
    setMode("survival");
  }, []);

  const clearPendingMission = useCallback(() => setPendingMissionId(null), []);

  const restartRound = useCallback(
    (missionId: string | null) => {
      launchMission(missionId ?? firstCampaignMissionId());
    },
    [launchMission],
  );

  const startTutorial = useCallback(() => {
    launchMission(tutorialMissionId(), {
      tutorial: true,
      loadout: DEFAULT_PLAYER_LOADOUT,
    });
  }, [launchMission]);

  const advanceTutorial = useCallback(
    () =>
      setTutorialStep((current) => Math.min(current + 1, TUTORIAL_STEP_COUNT)),
    [],
  );

  const endTutorial = useCallback(() => {
    resetFailureSequence();
    setTutorialActive(false);
    setTutorialStep(0);
    setPendingMissionId(null);
    setHasActiveRound(false);
    setMode("menu");
  }, []);

  const graphicsReady = readyRound === round;

  return {
    mode,
    round,
    playerLoadout,
    pendingMissionId,
    hasActiveRound,
    savedCampaign,
    tutorialActive,
    tutorialStep,
    graphicsReady,
    shellRef,
    setMode,
    setHasActiveRound,
    startNewCampaign,
    continueCampaign,
    recordMissionComplete,
    openSurvival,
    clearPendingMission,
    restartRound,
    startTutorial,
    advanceTutorial,
    endTutorial,
    markGraphicsReady,
  };
}
