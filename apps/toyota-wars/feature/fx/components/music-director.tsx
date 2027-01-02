// apps/toyota-wars/feature/fx/components/music-director.tsx
"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useGameFrame } from "@/render-loop";
import {
  musicManager,
  type MusicTrackKey,
} from "@/lib/audio/music.manager";
import {
  resetCombatMusicState,
  setCombatMusicActive,
  useCombatMusicSnapshot,
} from "@/lib/audio/music.combat-state";
import { resumeAudioContext } from "@/lib/audio/audio.context";
import { getRadioSnapshot, subscribeRadio } from "@/lib/radio/radio.store";
import { useActiveBark } from "@/store/barks/bark-selectors";
import type { FlowSnapshot } from "@/lib/mission-flow/mission-flow.types";
import type { GameScreen, GameState } from "@/feature/game/game.types";
import { useMission } from "@/store/missions/mission-selectors";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useCombatStore, useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { usePlayerGates } from "@/store/player/player-selectors";
import { useBattle } from "@/store/battle/battle-selectors";
import { useFxEvent } from "@/store/fx/fx-selectors";

const COMBAT_COOLDOWN_SEC = 18.0;
const ENEMY_FIRE_TRIGGER_RANGE_SQ = 380 * 380;
const ALLY_FIRE_TRIGGER_RANGE_SQ = 180 * 180;
const EXPLOSION_TRIGGER_RANGE_SQ = 150 * 150;
const NEARBY_HOSTILE_ENGAGE_SQ = 240 * 240;
const HOSTILE_COMPOUND_ENTER_SQ = 120 * 120;
const HOSTILE_COMPOUND_OCCUPIED_SQ = 100 * 100;
const PROXIMITY_POLL_INTERVAL_SEC = 0.4;

function resolveTargetMusicTrack({
  screen,
  game,
  flow,
  missionStatus,
  contactLocked,
  combatActive,
  hadContactInRound,
}: {
  screen: GameScreen;
  game: GameState;
  flow: FlowSnapshot;
  missionStatus: string;
  contactLocked: boolean;
  combatActive: boolean;
  hadContactInRound: boolean;
}): MusicTrackKey | null {
  // 1. Menus, pause overlay, controls/settings UI, survival & result screens
  if (
    screen.kind === "main-menu" ||
    screen.kind === "survival" ||
    screen.kind === "mission-result" ||
    screen.kind === "game-over"
  ) {
    return "menu";
  }

  // 2. Slow-motion failure / wasted sequence fades score out smoothly
  if (screen.kind === "failing") {
    return null;
  }

  // 3. Active mission (`screen.kind === "playing"`)
  // Post-combat debrief / extraction outro rides the calm roam horizon theme
  if (flow.debrief !== "idle") {
    return "roam";
  }

  // Active firefight takes highest priority once contact is unlocked
  if (combatActive && !contactLocked) {
    return "combat";
  }

  // Pre-mission briefings, recon drone marking & pre-action anticipation
  const inPreActionAnticipation =
    !game.graphicsReady ||
    !game.hasActiveRound ||
    missionStatus === "idle" ||
    missionStatus === "briefing" ||
    flow.beat === "briefing" ||
    flow.beat === "recon" ||
    contactLocked ||
    (flow.phase === "cutscene" && !hadContactInRound);

  if (inPreActionAnticipation) {
    return "briefing";
  }

  // Regular non-combat gameplay (player moving around the open desert)
  return "roam";
}

/**
 * Shell-level score arbiter mounted in `GameView` (outside `<Render />` so it
 * stays live across Main Menu, Controls/Settings, Survival, Briefings, Recon,
 * Open-Desert Roam, Combat, Pause Menu, and Result screens):
 * - `"menu"`     -> `/score/Desert_Protocol.m4a`
 * - `"briefing"` -> `/score/Desert_Infiltration.m4a`
 * - `"roam"`     -> `/score/Sahelian_Horizon.m4a`
 * - `"combat"`   -> `/score/Desert Assault.m4a`
 */
export function GameScoreDirector({
  screen,
  game,
  flow,
  uiBlocked = false,
}: {
  screen: GameScreen;
  game: GameState;
  flow: FlowSnapshot;
  uiBlocked?: boolean;
}) {
  const { mission, status } = useMission();
  const contactLocked = useCombatStore((state) => state.contactLocked);
  const combat = useCombatMusicSnapshot();
  const activeBark = useActiveBark();
  const radioMessages = useSyncExternalStore(
    subscribeRadio,
    getRadioSnapshot,
    getRadioSnapshot,
  );

  // Reset per-round combat flags whenever a new round launches or round ends
  useEffect(() => {
    resetCombatMusicState();
  }, [game.round, mission?.id]);

  useEffect(() => {
    if (!game.hasActiveRound && screen.kind !== "playing") {
      resetCombatMusicState();
    }
  }, [game.hasActiveRound, screen.kind]);

  const targetTrack = resolveTargetMusicTrack({
    screen,
    game,
    flow,
    missionStatus: status,
    contactLocked,
    combatActive: combat.active,
    hadContactInRound: combat.hadContactInRound,
  });

  // Transition smoothly whenever the resolved score state changes
  useEffect(() => {
    musicManager.setState(targetTrack);
  }, [targetTrack]);

  // Prioritize decoding the current screen's track first, then stream-decode the rest
  useEffect(() => {
    const order: MusicTrackKey[] =
      screen.kind === "playing"
        ? ["briefing", "roam", "combat", "menu"]
        : ["menu", "briefing", "roam", "combat"];
    void musicManager.preloadInOrder(order);
  }, [screen.kind === "playing"]);

  // Duck ~32% only while in-mission voice/cutscene/radio dialogue is active
  const dialogueActive =
    screen.kind === "playing" &&
    (activeBark !== null ||
      flow.phase === "cutscene" ||
      radioMessages.length > 0);
  useEffect(() => {
    musicManager.setDucked(dialogueActive);
  }, [dialogueActive]);

  // Only mute for UI block gates (e.g. mobile portrait rotate overlay), NEVER
  // for cutscenes or the Pause/Controls menu (which plays `Desert_Protocol.m4a`)
  useEffect(() => {
    musicManager.setPaused(uiBlocked);
  }, [uiBlocked]);

  // Browser tab visibility lifecycle
  useEffect(() => {
    if (typeof document === "undefined") return;
    const syncVisibility = () => {
      const hidden = document.visibilityState === "hidden";
      musicManager.setTabHidden(hidden);
      if (!hidden) {
        resumeAudioContext();
      }
    };
    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  return null;
}

/**
 * In-scene battlefield combat sensor mounted inside R3F `SceneContent`.
 * Monitors shots, telegraphs, near-misses, explosions, nearby hostiles, and
 * occupied enemy compounds with an 18s cooldown hysteresis, publishing live
 * combat state to `GameScoreDirector`.
 */
export function MusicDirector() {
  const { mission, status } = useMission();
  const arena = useArenaRuntime();
  const combatApi = useCombatStoreApi();
  const playerApi = usePlayerStoreApi();
  const { paused } = usePlayerGates();
  const { registry } = useBattle();

  const combatCooldownRef = useRef(0);
  const pollAccRef = useRef(0);
  const missionActiveRef = useRef(false);

  missionActiveRef.current = status === "active" && mission !== null;

  useEffect(() => {
    if (status !== "active") {
      combatCooldownRef.current = 0;
      setCombatMusicActive(false);
    }
  }, [mission?.id, status]);

  useEffect(() => {
    return () => {
      combatCooldownRef.current = 0;
      resetCombatMusicState();
    };
  }, []);

  const triggerCombat = () => {
    if (!missionActiveRef.current) return;
    if (combatApi.getState().contactLocked) return;
    combatCooldownRef.current = COMBAT_COOLDOWN_SEC;
    setCombatMusicActive(true);
  };

  // Entry trigger 1 & 2: player fires, nearby enemy fires, or nearby ally engages
  useFxEvent("shot", (event) => {
    if (!missionActiveRef.current) return;
    if (event.source === "player") {
      triggerCombat();
      return;
    }
    const { playerBody } = playerApi.getState();
    const dx = event.origin.x - playerBody.position.x;
    const dz = event.origin.z - playerBody.position.z;
    const distSq = dx * dx + dz * dz;
    if (event.team === "enemy" && distSq <= ENEMY_FIRE_TRIGGER_RANGE_SQ) {
      triggerCombat();
    } else if (event.team === "ally" && distSq <= ALLY_FIRE_TRIGGER_RANGE_SQ) {
      triggerCombat();
    }
  });

  // Entry trigger 2b: enemy primary attacker locks on / telegraphs, shells whizz/hit, or nearby blast
  useFxEvent("telegraph", () => {
    triggerCombat();
  });
  useFxEvent("whizz", () => {
    triggerCombat();
  });
  useFxEvent("explosion", (event) => {
    if (!missionActiveRef.current) return;
    const { playerBody } = playerApi.getState();
    const dx = event.position.x - playerBody.position.x;
    const dz = event.position.z - playerBody.position.z;
    if (dx * dx + dz * dz <= EXPLOSION_TRIGGER_RANGE_SQ) {
      triggerCombat();
    }
  });
  useFxEvent("impact", (event) => {
    if (event.team === "enemy") {
      const { playerBody } = playerApi.getState();
      const dx = event.point.x - playerBody.position.x;
      const dz = event.point.z - playerBody.position.z;
      if (dx * dx + dz * dz <= 24 * 24) {
        triggerCombat();
      }
    }
  });

  // Clear combat timer on battle reset
  useFxEvent("clear", () => {
    combatCooldownRef.current = 0;
    setCombatMusicActive(false);
  });

  // Hysteresis countdown + hostile proximity / hostile base-zone check
  useGameFrame((_, delta) => {
    if (!missionActiveRef.current) return;

    const { contactLocked, health } = combatApi.getState();
    if (contactLocked) {
      if (combatCooldownRef.current > 0) combatCooldownRef.current = 0;
      setCombatMusicActive(false);
      return;
    }

    // Freeze cooldown timer while paused (e.g. player inspecting Controls/Pause menu)
    if (paused) return;

    if (combatCooldownRef.current > 0) {
      combatCooldownRef.current = Math.max(
        0,
        combatCooldownRef.current - delta,
      );
    }

    pollAccRef.current += delta;
    if (pollAccRef.current < PROXIMITY_POLL_INTERVAL_SEC) return;
    pollAccRef.current = 0;

    const { playerBody, destroyed } = playerApi.getState();
    if (destroyed) return;

    const px = playerBody.position.x;
    const pz = playerBody.position.z;
    const enemies = registry.byTeam("enemy");

    let hostileNearby = false;
    let inHostileCompound = false;

    for (let i = 0; i < enemies.length; i += 1) {
      const enemy = enemies[i];
      if ((health[enemy.id] ?? 1) <= 0) continue;

      const dx = enemy.position.x - px;
      const dz = enemy.position.z - pz;
      if (dx * dx + dz * dz <= NEARBY_HOSTILE_ENGAGE_SQ) {
        hostileNearby = true;
        break;
      }
    }

    // Entry trigger 3: entering an active hostile base/checkpoint/village compound
    if (!hostileNearby && enemies.length > 0) {
      for (let s = 0; s < arena.structures.length; s += 1) {
        const structure = arena.structures[s];
        const sdx = structure.position.x - px;
        const sdz = structure.position.z - pz;
        if (sdx * sdx + sdz * sdz > HOSTILE_COMPOUND_ENTER_SQ) continue;

        for (let i = 0; i < enemies.length; i += 1) {
          const enemy = enemies[i];
          if ((health[enemy.id] ?? 1) <= 0) continue;
          const edx = enemy.position.x - structure.position.x;
          const edz = enemy.position.z - structure.position.z;
          if (edx * edx + edz * edz <= HOSTILE_COMPOUND_OCCUPIED_SQ) {
            inHostileCompound = true;
            break;
          }
        }
        if (inHostileCompound) break;
      }
    }

    if (inHostileCompound || hostileNearby) {
      if (inHostileCompound) {
        combatCooldownRef.current = Math.max(
          combatCooldownRef.current,
          COMBAT_COOLDOWN_SEC,
        );
      }
      setCombatMusicActive(true);
      return;
    }

    // Fade back to roam once the 18s cooldown expires AND no active hostiles remain nearby
    if (combatCooldownRef.current <= 0) {
      setCombatMusicActive(false);
    }
  }, "postSimSync");

  return null;
}
