// apps/toyota-wars/store/combat-store.ts
import { createStore } from "zustand/vanilla";
import {
  resetCombatActivity,
  COMBAT_CONFIG,
  type FireRequest,
  type VehiclePart,
  type HealthMap,
  type PartHealthMap,
  type Team,
} from "@toyota/combat";
import { createGameEventBus } from "@toyota/missions";
import type { EventBus, GameEvents } from "@toyota/missions";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import type {
  BattleRoster,
  RosterSquad,
  RosterUnit,
} from "@/lib/squad/squad.roster";
import type {
  AllyAttackOrder,
  AllyMoveOrder,
  FireDesignation,
  FireDesignationGroup,
  SquadDirective,
} from "@/lib/squad/squad.types";
import { ALLY_ATTACK_MODE, SQUAD_DIRECTIVE } from "@/lib/squad/squad.types";
import { SQUAD_CONFIG } from "@/lib/squad/squad.config";
import type { FormationType } from "@/lib/tactics/tactics.formation";
import { createInitialRoster } from "@/feature/vehciles/spawns";

export type CombatStatsState = {
  enemiesDestroyed: number;
  currentAmmo: number;
  reserveAmmo: number;
};

type PlayerAggroEntry = {
  score: number;
  expiresAt: number;
};

export type VehicleSwitchAction = "cycle" | "return" | "select";

export type VehicleSwitchRequest = {
  seq: number;
  action: VehicleSwitchAction;
  targetUnitId?: string;
};

function countLiving(
  units: readonly RosterUnit[],
  health: HealthMap,
  team: Team,
): number {
  let count = 0;
  for (const unit of units) {
    if (unit.team !== team || unit.kind !== "tank") continue;
    if ((health[unit.id] ?? unit.maxHealth) > 0) count += 1;
  }
  return count;
}

function countTotal(units: readonly RosterUnit[], team: Team): number {
  let count = 0;
  for (const unit of units) {
    if (unit.team === team && unit.kind === "tank") count += 1;
  }
  return count;
}

function deriveOutcome(units: readonly RosterUnit[], health: HealthMap) {
  const livingAllies = countLiving(units, health, "ally");
  const livingEnemies = countLiving(units, health, "enemy");
  const hasBattle =
    countTotal(units, "ally") > 0 && countTotal(units, "enemy") > 0;
  const winner: Team | null = !hasBattle
    ? null
    : livingEnemies === 0
      ? "ally"
      : livingAllies === 0
        ? "enemy"
        : null;

  return { livingAllies, livingEnemies, winner };
}

export const AUTO_RECON_MARK_ID = "AUTO";

export type ReconMark = {
  id: string;
  x: number;
  z: number;
};

export interface CombatStoreState {
  roster: BattleRoster;
  events: EventBus<GameEvents>;
  health: HealthMap;
  partHealth: PartHealthMap;
  dyingUnits: Record<string, true>;
  units: readonly RosterUnit[];
  squads: readonly RosterSquad[];
  resetEpoch: number;
  livingAllies: number;
  livingEnemies: number;
  winner: Team | null;
  stats: CombatStatsState;
  maxAmmo: number;
  controlledUnitId: string;
  vehicleSwitchRequest: VehicleSwitchRequest | null;
  playerCompanionId: string | null;
  allyDirective: SquadDirective;
  allyOrdersIssued: boolean;
  allyHoldPosition: boolean;
  attackOrder: AllyAttackOrder | null;
  allyMoveOrder: AllyMoveOrder | null;
  reconMarks: readonly ReconMark[];
  autoReconMarked: boolean;
  contactLocked: boolean;
  issueAllyMove: (point: { x: number; z: number }) => void;
  clearAllyMoveOrder: () => void;
  addReconMark: (point: { x: number; z: number }) => void;
  setAutoReconMark: (point: { x: number; z: number } | null) => void;
  clearReconMarks: () => void;
  allyFormation: FormationType;
  fireDesignation: FireDesignation | null;
  syncRosterSnapshot: () => void;
  setCurrentAmmo: (currentAmmo: number) => void;
  setReserveAmmo: (reserveAmmo: number) => void;
  setMaxAmmo: (maxAmmo: number) => void;
  setControlledUnitId: (id: string) => void;
  requestVehicleSwitch: (
    action: VehicleSwitchAction,
    targetUnitId?: string,
  ) => void;
  setPlayerCompanionId: (id: string | null) => void;
  setContactLocked: (locked: boolean) => void;
  onAllyDirectiveChange: (directive: SquadDirective) => void;
  issueAllyHoldPosition: () => void;
  issueAllyAttack: (
    targetId?: string,
    point?: { x: number; z: number },
  ) => void;
  clearAllyAttackOrder: () => void;
  onAllyFormationChange: (formation: FormationType) => void;
  designateFire: (
    group: FireDesignationGroup,
    point: { x: number; z: number },
    targetId?: string,
  ) => void;
  clearFireDesignation: () => void;
  enemySquadDirectives: Record<string, SquadDirective>;
  setEnemySquadDirective: (squadId: string, directive: SquadDirective) => void;
  clearEnemySquadDirectives: () => void;
  onHit: (
    id: string,
    part: VehiclePart,
    damage: number,
    source?: FireRequest["source"],
  ) => void;
  onKill: (team: Team, id: string) => void;
  getHealth: (id: string) => number;
  recordPlayerDamage: (targetId: string, damage: number) => void;
  getPlayerAggro: (targetId: string) => number;
  enemyFireAt: Record<string, number>;
  recordEnemyFire: (unitId: string) => void;
  resetBattle: () => void;
  dispose: () => void;
}

export function createCombatStore() {
  let fireDesignationId = 0;
  let fireDesignationTimeout: ReturnType<typeof setTimeout> | null = null;
  let vehicleSwitchSequence = 0;
  const killedIds = new Set<string>();
  const dyingTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const playerAggro = new Map<string, PlayerAggroEntry>();
  const roster = createInitialRoster();
  const events = createGameEventBus();
  const initialSnapshot = roster.getSnapshot();
  const initialOutcome = deriveOutcome(
    initialSnapshot.units,
    initialSnapshot.health,
  );

  const clearDesignationTimer = () => {
    if (fireDesignationTimeout !== null) {
      clearTimeout(fireDesignationTimeout);
      fireDesignationTimeout = null;
    }
  };

  const store = createStore<CombatStoreState>()((set, get) => {
    const finalizeKill = (team: Team, id: string) => {
      if (killedIds.has(id)) return;
      const { roster, events, controlledUnitId, fireDesignation } = get();
      const unit = roster.getUnit(id);
      if (!unit) return;

      killedIds.add(id);
      perfMetrics.recordEvent("combat.kill");
      roster.killUnit(id);

      const shouldClearDesignation = fireDesignation?.targetId === id;
      if (shouldClearDesignation) {
        clearDesignationTimer();
      }

      set((state) => ({
        fireDesignation: shouldClearDesignation ? null : state.fireDesignation,
        attackOrder:
          state.attackOrder?.mode === ALLY_ATTACK_MODE.FOCUS &&
          state.attackOrder.targetId === id
            ? { mode: ALLY_ATTACK_MODE.SEEK, issuedAt: performance.now() }
            : state.attackOrder,
        stats:
          team === "ally" && unit.team === "enemy"
            ? {
                ...state.stats,
                enemiesDestroyed: state.stats.enemiesDestroyed + 1,
              }
            : state.stats,
      }));

      if (unit.kind === "player" || id === controlledUnitId) {
        events.emit("playerDestroyed", {});
      } else {
        events.emit("unitDestroyed", {
          unitId: id,
          killerTeam: team,
          victimTeam: unit.team,
        });
      }
    };

    const clearDying = () => {
      for (const timer of dyingTimers.values()) clearTimeout(timer);
      dyingTimers.clear();
      set((state) =>
        Object.keys(state.dyingUnits).length === 0 ? state : { dyingUnits: {} },
      );
    };

    const beginDying = (team: Team, id: string) => {
      if (killedIds.has(id) || dyingTimers.has(id)) return;
      const unit = get().roster.getUnit(id);
      if (!unit) return;

      dyingTimers.set(
        id,
        setTimeout(() => {
          dyingTimers.delete(id);
          set((state) => {
            if (!(id in state.dyingUnits)) return state;
            const dyingUnits = { ...state.dyingUnits };
            delete dyingUnits[id];
            return { dyingUnits };
          });
          finalizeKill(team, id);
        }, COMBAT_CONFIG.DYING_DURATION_MS),
      );

      get().roster.setUnitVitals(id, 1, get().partHealth);
      set((state) => ({ dyingUnits: { ...state.dyingUnits, [id]: true } }));
    };

    return {
      roster,
      events,
      health: initialSnapshot.health,
      partHealth: initialSnapshot.partHealth,
      dyingUnits: {},
      units: initialSnapshot.units,
      squads: initialSnapshot.squads,
      resetEpoch: initialSnapshot.resetEpoch,
      ...initialOutcome,

      stats: {
        enemiesDestroyed: 0,
        currentAmmo: 100,
        reserveAmmo: 300,
      },
      maxAmmo: 100,
      reserveAmmo: 300,
      controlledUnitId: COMBAT_CONFIG.PLAYER_ID,
      vehicleSwitchRequest: null,
      playerCompanionId: null,

      allyDirective: SQUAD_DIRECTIVE.HOLD,
      allyOrdersIssued: false,
      allyHoldPosition: false,
      attackOrder: null,
      allyMoveOrder: null,
      reconMarks: [],
      autoReconMarked: false,
      contactLocked: false,
      allyFormation: "wedge",
      fireDesignation: null,
      enemySquadDirectives: {},

      syncRosterSnapshot: () => {
        const snap = get().roster.getSnapshot();
        set({
          health: snap.health,
          partHealth: snap.partHealth,
          units: snap.units,
          squads: snap.squads,
          resetEpoch: snap.resetEpoch,
          ...deriveOutcome(snap.units, snap.health),
        });
      },

      setCurrentAmmo: (currentAmmo) => {
        perfMetrics.recordEvent("player.ammoPublish");
        set((state) =>
          state.stats.currentAmmo === currentAmmo
            ? state
            : { stats: { ...state.stats, currentAmmo } },
        );
      },

      setReserveAmmo: (reserveAmmo) => {
        set((state) =>
          state.stats.reserveAmmo === reserveAmmo
            ? state
            : { stats: { ...state.stats, reserveAmmo } },
        );
      },

      setMaxAmmo: (maxAmmo) => {
        set((state) => (state.maxAmmo === maxAmmo ? state : { maxAmmo }));
      },

      setControlledUnitId: (id) => {
        clearDesignationTimer();
        set({
          fireDesignation: null,
          attackOrder: null,
          allyMoveOrder: null,
          allyDirective: SQUAD_DIRECTIVE.HOLD,
          allyOrdersIssued: true,
          allyHoldPosition: false,
          controlledUnitId: id,
        });
        perfMetrics.recordEvent("vehicle.switch");
      },

      requestVehicleSwitch: (action, targetUnitId) => {
        vehicleSwitchSequence += 1;
        perfMetrics.recordEvent("vehicle.switchRequest");
        set({
          vehicleSwitchRequest: {
            seq: vehicleSwitchSequence,
            action,
            targetUnitId,
          },
        });
      },

      setPlayerCompanionId: (id) => set({ playerCompanionId: id }),

      onAllyDirectiveChange: (directive) => {
        const shouldClearAdvanceOrders = directive !== SQUAD_DIRECTIVE.ADVANCE;
        if (shouldClearAdvanceOrders) {
          clearDesignationTimer();
        }
        set((state) => ({
          allyDirective: directive,
          allyOrdersIssued: true,
          allyHoldPosition: false,
          attackOrder: shouldClearAdvanceOrders ? null : state.attackOrder,
          allyMoveOrder: shouldClearAdvanceOrders ? null : state.allyMoveOrder,
          fireDesignation: shouldClearAdvanceOrders
            ? null
            : state.fireDesignation,
        }));
      },

      issueAllyHoldPosition: () => {
        clearDesignationTimer();
        set({
          allyDirective: SQUAD_DIRECTIVE.HOLD,
          allyOrdersIssued: true,
          allyHoldPosition: true,
          attackOrder: null,
          allyMoveOrder: null,
          fireDesignation: null,
        });
      },

      issueAllyAttack: (
        targetId?: string,
        point?: { x: number; z: number },
      ) => {
        clearDesignationTimer();
        set({
          allyDirective: SQUAD_DIRECTIVE.ADVANCE,
          allyOrdersIssued: true,
          allyHoldPosition: false,
          allyMoveOrder: null,
          fireDesignation: null,
          attackOrder: {
            mode: targetId ? ALLY_ATTACK_MODE.FOCUS : ALLY_ATTACK_MODE.SEEK,
            targetId,
            point,
            issuedAt: performance.now(),
          },
        });
      },

      clearAllyAttackOrder: () => set({ attackOrder: null }),
      issueAllyMove: (point: { x: number; z: number }) => {
        clearDesignationTimer();
        set({
          allyDirective: SQUAD_DIRECTIVE.ADVANCE,
          allyOrdersIssued: true,
          allyHoldPosition: false,
          attackOrder: null,
          fireDesignation: null,
          allyMoveOrder: {
            point,
            issuedAt: performance.now(),
          },
        });
      },
      clearAllyMoveOrder: () => set({ allyMoveOrder: null }),
      addReconMark: (point) =>
        set((state) =>
          state.autoReconMarked
            ? state
            : {
                reconMarks: [
                  {
                    id: "R1",
                    x: point.x,
                    z: point.z,
                  },
                ],
              },
        ),
      setAutoReconMark: (point) =>
        set((state) => {
          if (!point) {
            if (!state.autoReconMarked) return state;
            return {
              reconMarks: state.reconMarks.filter(
                (mark) => mark.id !== AUTO_RECON_MARK_ID,
              ),
              autoReconMarked: false,
            };
          }

          const current = state.reconMarks[0];
          if (
            state.autoReconMarked &&
            current &&
            current.x === point.x &&
            current.z === point.z
          ) {
            return state;
          }

          return {
            reconMarks: [{ id: AUTO_RECON_MARK_ID, x: point.x, z: point.z }],
            autoReconMarked: true,
          };
        }),
      clearReconMarks: () => set({ reconMarks: [], autoReconMarked: false }),

      setContactLocked: (locked) =>
        set((state) =>
          state.contactLocked === locked ? state : { contactLocked: locked },
        ),

      onAllyFormationChange: (formation) => set({ allyFormation: formation }),

      designateFire: (group, point, targetId) => {
        clearDesignationTimer();
        fireDesignationId += 1;
        const designation: FireDesignation = {
          id: fireDesignationId,
          point: { ...point },
          targetId,
          group,
          expiresAt: performance.now() + SQUAD_CONFIG.designateDurationMs,
        };
        fireDesignationTimeout = setTimeout(() => {
          fireDesignationTimeout = null;
          set({ fireDesignation: null });
        }, SQUAD_CONFIG.designateDurationMs);
        set({ fireDesignation: designation });
      },

      clearFireDesignation: () => {
        clearDesignationTimer();
        set({ fireDesignation: null });
      },

      setEnemySquadDirective: (squadId, directive) =>
        set((state) => ({
          enemySquadDirectives: {
            ...state.enemySquadDirectives,
            [squadId]: directive,
          },
        })),

      clearEnemySquadDirectives: () => set({ enemySquadDirectives: {} }),

      onHit: (id, part, damage, source) => {
        const { roster, events, controlledUnitId } = get();
        if (roster.getHealth(id) <= 0) return;
        perfMetrics.recordEvent("combat.hit");
        roster.damageUnit(id, part, damage, dyingTimers.has(id) ? 1 : 0);
        if (source !== undefined && id === controlledUnitId && damage > 0) {
          events.emit("takingFire", {});
        }
        // TODO: emit team once roster.team lookup is available
        if (damage > 0 && id !== controlledUnitId) {
          events.emit("unitDamaged", { unitId: id, team: "ally" });
        }
      },

      onKill: (team, id) => {
        beginDying(team, id);
      },

      getHealth: (id) => get().roster.getHealth(id),

      recordPlayerDamage: (targetId, damage) => {
        const now = performance.now();
        const previous = playerAggro.get(targetId);
        const score =
          (previous && previous.expiresAt > now ? previous.score : 0) + damage;
        playerAggro.set(targetId, {
          score,
          expiresAt: now + COMBAT_CONFIG.PLAYER_AGGRO_DURATION_MS,
        });
      },

      getPlayerAggro: (targetId) => {
        const entry = playerAggro.get(targetId);
        if (!entry) return 0;
        if (entry.expiresAt <= performance.now()) {
          playerAggro.delete(targetId);
          return 0;
        }
        return entry.score;
      },

      enemyFireAt: {},

      recordEnemyFire: (unitId) => {
        set((state) => ({
          enemyFireAt: {
            ...state.enemyFireAt,
            [unitId]: performance.now(),
          },
        }));
      },

      resetBattle: () => {
        resetCombatActivity();
        clearDesignationTimer();
        clearDying();
        killedIds.clear();
        playerAggro.clear();

        const { roster } = get();
        roster.clear();
        const snap = roster.getSnapshot();

        set({
          health: snap.health,
          partHealth: snap.partHealth,
          units: snap.units,
          squads: snap.squads,
          resetEpoch: snap.resetEpoch,
          ...deriveOutcome(snap.units, snap.health),
          stats: {
            enemiesDestroyed: 0,
            currentAmmo: 100,
            reserveAmmo: 300,
          },
          allyDirective: SQUAD_DIRECTIVE.HOLD,
          allyOrdersIssued: false,
          allyHoldPosition: false,
          attackOrder: null,
          allyMoveOrder: null,
          reconMarks: [],
          autoReconMarked: false,
          contactLocked: false,
          fireDesignation: null,
          enemySquadDirectives: {},
          controlledUnitId: COMBAT_CONFIG.PLAYER_ID,
          vehicleSwitchRequest: null,
          playerCompanionId: null,
          dyingUnits: {},
          enemyFireAt: {},
        });
      },

      dispose: () => {
        clearDesignationTimer();
        clearDying();
        killedIds.clear();
        playerAggro.clear();
      },
    };
  });

  return store;
}
