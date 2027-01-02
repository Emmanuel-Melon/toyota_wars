// apps/toyota-wars/feature/fx/components/music-director.tsx
"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import { useGameFrame } from "@/render-loop";
import { musicManager } from "@/lib/audio/music.manager";
import { resumeAudioContext } from "@/lib/audio/audio.context";
import { getRadioSnapshot, subscribeRadio } from "@/lib/radio/radio.store";
import { useActiveBark } from "@/store/barks/bark-selectors";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { useMission } from "@/store/missions/mission-selectors";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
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

/**
 * Drives the scalable `musicManager` from live battlefield state:
 * - Preloads score tracks asynchronously during mission initialization
 * - Triggers `"combat"` on player fire, enemy fire/telegraph/lock-on, or
 *   entering an active hostile base/village combat zone
 * - Maintains a 14s cooldown hysteresis timer so brief reloads/repositioning
 *   never cut the score early
 * - Ducks ~32% while radio/bark/cutscene dialogue is on screen
 * - Mutes smoothly on pause or browser tab switch
 */
export function MusicDirector() {
  const { mission, status } = useMission();
  const arena = useArenaRuntime();
  const combatApi = useCombatStoreApi();
  const playerApi = usePlayerStoreApi();
  const { paused } = usePlayerGates();
  const { registry } = useBattle();
  const flow = useMissionFlow();
  const activeBark = useActiveBark();
  const radioMessages = useSyncExternalStore(
    subscribeRadio,
    getRadioSnapshot,
    getRadioSnapshot,
  );

  const combatCooldownRef = useRef(0);
  const pollAccRef = useRef(0);
  const missionActiveRef = useRef(false);

  missionActiveRef.current = status === "active" && mission !== null;

  // Non-blocking preload during mission initialization
  useEffect(() => {
    musicManager.preloadAll();
  }, [mission?.id]);

  // Reset / fade out cleanly when leaving active mission (menu / victory / reset)
  useEffect(() => {
    if (status !== "active") {
      combatCooldownRef.current = 0;
      musicManager.setState(null);
    }
  }, [mission?.id, status]);

  useEffect(() => {
    return () => {
      musicManager.stop(0.6);
    };
  }, []);

  // Dialogue ducking (~32% dip during radio/bark/cutscene subtitles)
  const dialogueActive =
    activeBark !== null ||
    flow.phase === "cutscene" ||
    radioMessages.length > 0;
  useEffect(() => {
    musicManager.setDucked(dialogueActive);
  }, [dialogueActive]);

  // Pause & browser tab visibility lifecycle
  useEffect(() => {
    musicManager.setPaused(paused);
  }, [paused]);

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

  const triggerCombat = () => {
    if (!missionActiveRef.current) return;
    if (combatApi.getState().contactLocked) return;
    combatCooldownRef.current = COMBAT_COOLDOWN_SEC;
    if (musicManager.getState() !== "combat") {
      musicManager.setState("combat");
    }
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
    musicManager.setState(null);
  });

  // Hysteresis countdown + hostile proximity / hostile base-zone check
  useGameFrame((_, delta) => {
    if (!missionActiveRef.current) return;

    const { contactLocked, health } = combatApi.getState();
    if (contactLocked) {
      if (combatCooldownRef.current > 0) combatCooldownRef.current = 0;
      if (musicManager.getState() === "combat") musicManager.setState(null);
      return;
    }

    if (combatCooldownRef.current > 0) {
      combatCooldownRef.current = Math.max(0, combatCooldownRef.current - delta);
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
      // Refresh cooldown when entering a hostile compound or engaging nearby enemies
      if (inHostileCompound) {
        combatCooldownRef.current = Math.max(
          combatCooldownRef.current,
          COMBAT_COOLDOWN_SEC,
        );
      }
      if (musicManager.getState() !== "combat") {
        musicManager.setState("combat");
      }
      return;
    }

    // Only fade out once the 14s cooldown expires AND no active hostiles remain nearby
    if (combatCooldownRef.current <= 0 && musicManager.getState() === "combat") {
      musicManager.setState(null);
    }
  }, "postSimSync");

  return null;
}
