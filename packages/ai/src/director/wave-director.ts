// packages/ai/src/director/wave-director.ts
import type { AttackTokenType } from "./player-engagement";

export type DirectorState = "BUILD_UP" | "PEAK" | "RELAX" | "WAVE_CLEAR";

export type WaveSquadRole = AttackTokenType;

export interface SquadTemplate {
  id: string;
  /** Threat budget cost for the entire squad. */
  cost: number;
  roles: readonly WaveSquadRole[];
  /** Unit template ids mapped 1:1 to `roles` (e.g. "light", "medium", "heavy"). */
  vehicleTypes: readonly string[];
  /** Minimum wave number at which this squad template unlocks. */
  minWave: number;
  /** Relative selection weight when multiple templates are eligible. */
  weight?: number;
}

export interface WaveConfig {
  waveNumber: number;
  /** Total threat points to spend before this wave completes. */
  totalThreatBudget: number;
  /** Hard cap on simultaneous active enemy vehicles. */
  maxActiveEnemies: number;
  /** Trigger next squad spawn when active enemies drop to or below this floor. */
  minActiveFloor: number;
  /** Pause duration during RELAX state (seconds). */
  breatherSeconds: number;
}

export const DEFAULT_ARCHETYPE_COSTS: Readonly<Record<string, number>> = {
  light: 1,
  medium: 2,
  heavy: 4,
  radar: 1,
};

export function archetypeCost(vehicleType: string): number {
  return DEFAULT_ARCHETYPE_COSTS[vehicleType] ?? 1;
}

export const DEFAULT_SQUAD_TEMPLATES: readonly SquadTemplate[] = [
  {
    id: "raider-pack",
    cost: 3,
    roles: ["primary", "flank", "suppression"],
    vehicleTypes: ["light", "light", "light"],
    minWave: 1,
    weight: 1.1,
  },
  {
    id: "gun-truck-lance",
    cost: 4,
    roles: ["primary", "flank", "suppression"],
    vehicleTypes: ["medium", "light", "light"],
    minWave: 1,
    weight: 1.4,
  },
  {
    id: "assault-wedge",
    cost: 5,
    roles: ["primary", "flank", "suppression"],
    vehicleTypes: ["medium", "medium", "light"],
    minWave: 2,
    weight: 1.3,
  },
  {
    id: "heavy-spearhead",
    cost: 7,
    roles: ["primary", "flank", "suppression"],
    vehicleTypes: ["heavy", "medium", "light"],
    minWave: 3,
    weight: 1.1,
  },
  {
    id: "armored-column",
    cost: 8,
    roles: ["primary", "flank", "suppression"],
    vehicleTypes: ["heavy", "medium", "medium"],
    minWave: 4,
    weight: 1.0,
  },
];

const DEFAULT_WAVE_BUDGETS = [12, 18, 26, 36] as const;

export function createWaveConfig(
  waveNumber: number,
  overrides: {
    maxActiveEnemies?: number;
    minActiveFloor?: number;
    breatherSeconds?: number;
    budgetScale?: number;
  } = {},
): WaveConfig {
  const n = Math.max(1, Math.floor(waveNumber));
  const baseBudget =
    n <= DEFAULT_WAVE_BUDGETS.length
      ? DEFAULT_WAVE_BUDGETS[n - 1]
      : DEFAULT_WAVE_BUDGETS[DEFAULT_WAVE_BUDGETS.length - 1] + (n - 4) * 12;
  const totalThreatBudget = Math.max(
    3,
    Math.round(baseBudget * (overrides.budgetScale ?? 1)),
  );
  const scaledCap = Math.min(9, 5 + n);
  const maxActiveEnemies = Math.max(
    3,
    overrides.maxActiveEnemies ?? scaledCap,
  );
  const minActiveFloor = Math.min(
    maxActiveEnemies - 1,
    Math.max(1, overrides.minActiveFloor ?? (n >= 3 ? 3 : 2)),
  );
  const breatherSeconds = overrides.breatherSeconds ?? (n >= 3 ? 12 : 14);

  return {
    waveNumber: n,
    totalThreatBudget,
    maxActiveEnemies,
    minActiveFloor,
    breatherSeconds,
  };
}

export interface WaveDirectorConfig {
  /** Optional explicit wave sequence; if omitted or exceeded when continuousWaves is true, waves auto-scale. */
  waves?: readonly WaveConfig[];
  /** If true, keeps escalating waves indefinitely (for survive/defend missions). */
  continuousWaves: boolean;
  /** Initial delay before the first director spawn (seconds). */
  startDelaySeconds: number;
  /** Minimum interval between squad spawn orders (seconds). */
  minSpawnIntervalSec: number;
  /** Intensity threshold (0-100) that triggers PEAK. */
  peakIntensityThreshold: number;
  /** How long PEAK holds steady before transitioning to RELAX (seconds). */
  peakHoldSeconds: number;
  /** Player hull fraction below which the director immediately grants a RELAX breather. */
  lowHullRelaxThreshold: number;
  /** Seconds without player damage before intensity decays naturally. */
  damageDecayDelaySec: number;
  /** Intensity decay rate per second when no recent damage. */
  baseDecayPerSec: number;
  /** Faster intensity decay rate per second when no enemies are within close range. */
  clearAreaDecayPerSec: number;
  /** Intensity gained per second per enemy within close range. */
  nearbyEnemyIntensityPerSec: number;
  /** Delay in WAVE_CLEAR before rolling into the next wave (seconds). */
  waveClearDelaySec: number;
  /** Remaining active enemies allowed to trigger rolling WAVE_CLEAR (0 = full clear). */
  stragglerClearThreshold: number;
  /** Default wave scaling overrides when auto-generating waves. */
  maxActiveEnemies?: number;
  minActiveFloor?: number;
  breatherSeconds?: number;
  budgetScale?: number;
  templates: readonly SquadTemplate[];
}

export const DEFAULT_WAVE_DIRECTOR_CONFIG: WaveDirectorConfig = {
  continuousWaves: true,
  startDelaySeconds: 4,
  minSpawnIntervalSec: 3.5,
  peakIntensityThreshold: 80,
  peakHoldSeconds: 8,
  lowHullRelaxThreshold: 0.35,
  damageDecayDelaySec: 3,
  baseDecayPerSec: 5,
  clearAreaDecayPerSec: 9,
  nearbyEnemyIntensityPerSec: 2,
  waveClearDelaySec: 4,
  stragglerClearThreshold: 0,
  templates: DEFAULT_SQUAD_TEMPLATES,
};

export interface WaveDirectorTickInput {
  /** Number of currently living enemies on the battlefield. */
  activeEnemies: number;
  /** Number of living enemies within close pressure range (e.g. <= 130 m). */
  nearbyEnemies: number;
  /** Vehicles currently queued in staggered convoy spawns not yet materialized. */
  pendingSpawnUnits: number;
  /** Current player hull fraction (0..1). */
  playerHullFraction: number;
  /** Current living ally vehicle count. */
  allyCount: number;
  rng?: () => number;
}

export interface WaveSpawnOrder {
  waveNumber: number;
  template: SquadTemplate;
  priority: "floor" | "drip";
}

export interface WaveDirectorSnapshot {
  state: DirectorState;
  waveNumber: number;
  intensity: number;
  remainingBudget: number;
  totalThreatBudget: number;
  activeEnemies: number;
  pendingSpawnUnits: number;
  maxActiveEnemies: number;
  minActiveFloor: number;
  stateTimer: number;
  recycledCount: number;
  wavesCleared: number;
  completed: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function defaultRng(): number {
  return Math.random();
}

/**
 * AI Wave Director (Build -> Peak -> Relax -> Wave Clear).
 *
 * Manages escalating threat budgets, hard active enemy caps, player-pressure
 * intensity pacing, low-hull breathers, and stale-enemy budget refunds.
 */
export class WaveDirector {
  private readonly config: WaveDirectorConfig;
  private waveIndex = 0;
  private currentWave: WaveConfig;
  private state: DirectorState = "BUILD_UP";
  private intensity = 0;
  private remainingBudget: number;
  private stateTimer = 0;
  private startDelayRemaining: number;
  private spawnCooldown = 0;
  private timeSincePlayerDamage = 99;
  private lowHullBreatherCooldown = 0;
  private recycledCount = 0;
  private wavesCleared = 0;
  private completed = false;
  private lastActiveEnemies = 0;
  private lastPendingSpawnUnits = 0;

  constructor(config: Partial<WaveDirectorConfig> = {}) {
    this.config = {
      ...DEFAULT_WAVE_DIRECTOR_CONFIG,
      ...config,
      templates: config.templates ?? DEFAULT_SQUAD_TEMPLATES,
    };
    this.currentWave = this.waveForIndex(0);
    this.remainingBudget = this.currentWave.totalThreatBudget;
    this.startDelayRemaining = Math.max(0, this.config.startDelaySeconds);
  }

  private waveForIndex(index: number): WaveConfig {
    const explicit = this.config.waves;
    if (explicit && index < explicit.length) {
      return explicit[index];
    }
    return createWaveConfig(index + 1, {
      maxActiveEnemies: this.config.maxActiveEnemies,
      minActiveFloor: this.config.minActiveFloor,
      breatherSeconds: this.config.breatherSeconds,
      budgetScale: this.config.budgetScale,
    });
  }

  /** Call when the player takes damage (`damagePercent` in 0..100, e.g. 15 for 15% hull). */
  public recordPlayerDamage(damagePercent: number): void {
    if (damagePercent <= 0) return;
    this.intensity = clamp(this.intensity + damagePercent * 1.5, 0, 100);
    this.timeSincePlayerDamage = 0;
  }

  /** Call when an allied vehicle is destroyed. */
  public recordAllyDestroyed(): void {
    this.intensity = clamp(this.intensity + 15, 0, 100);
  }

  /**
   * Refunds threat budget when a stale enemy is silently recycled so the
   * director can respawn a fresh interceptor ahead of the player.
   */
  public refundThreatCost(cost: number): void {
    if (cost <= 0) return;
    this.recycledCount += 1;
    this.remainingBudget = Math.min(
      this.currentWave.totalThreatBudget,
      this.remainingBudget + cost,
    );
    if (this.state === "WAVE_CLEAR" && !this.completed) {
      this.state = "BUILD_UP";
      this.stateTimer = 0;
    }
  }

  /** Commits budget when a spawn order is accepted by the SpawnResolver. */
  public commitSpawn(cost: number): void {
    this.remainingBudget = Math.max(0, this.remainingBudget - Math.max(0, cost));
    this.spawnCooldown = this.config.minSpawnIntervalSec;
  }

  public getState(): DirectorState {
    return this.state;
  }

  public getSnapshot(): WaveDirectorSnapshot {
    return {
      state: this.state,
      waveNumber: this.currentWave.waveNumber,
      intensity: this.intensity,
      remainingBudget: this.remainingBudget,
      totalThreatBudget: this.currentWave.totalThreatBudget,
      activeEnemies: this.lastActiveEnemies,
      pendingSpawnUnits: this.lastPendingSpawnUnits,
      maxActiveEnemies: this.currentWave.maxActiveEnemies,
      minActiveFloor: this.currentWave.minActiveFloor,
      stateTimer: this.stateTimer,
      recycledCount: this.recycledCount,
      wavesCleared: this.wavesCleared,
      completed: this.completed,
    };
  }

  public reset(): void {
    this.waveIndex = 0;
    this.currentWave = this.waveForIndex(0);
    this.state = "BUILD_UP";
    this.intensity = 0;
    this.remainingBudget = this.currentWave.totalThreatBudget;
    this.stateTimer = 0;
    this.startDelayRemaining = Math.max(0, this.config.startDelaySeconds);
    this.spawnCooldown = 0;
    this.timeSincePlayerDamage = 99;
    this.lowHullBreatherCooldown = 0;
    this.recycledCount = 0;
    this.wavesCleared = 0;
    this.completed = false;
    this.lastActiveEnemies = 0;
    this.lastPendingSpawnUnits = 0;
  }

  /**
   * Advances intensity, pacing state machine, and returns a `WaveSpawnOrder`
   * when the director wants to materialize a new squad (or `null` when holding).
   */
  public update(
    input: WaveDirectorTickInput,
    dt: number,
  ): WaveSpawnOrder | null {
    const step = Math.max(0, dt);
    this.lastActiveEnemies = input.activeEnemies;
    this.lastPendingSpawnUnits = input.pendingSpawnUnits;

    if (this.completed) return null;

    // 1. Update timers
    this.timeSincePlayerDamage += step;
    if (this.spawnCooldown > 0) {
      this.spawnCooldown = Math.max(0, this.spawnCooldown - step);
    }
    if (this.lowHullBreatherCooldown > 0) {
      this.lowHullBreatherCooldown = Math.max(
        0,
        this.lowHullBreatherCooldown - step,
      );
    }
    if (this.startDelayRemaining > 0) {
      this.startDelayRemaining = Math.max(0, this.startDelayRemaining - step);
    }

    // 2. Update intensity curve (0..100)
    if (input.nearbyEnemies > 0) {
      this.intensity +=
        input.nearbyEnemies * this.config.nearbyEnemyIntensityPerSec * step;
    }
    if (this.timeSincePlayerDamage >= this.config.damageDecayDelaySec) {
      const decayRate =
        input.nearbyEnemies === 0
          ? this.config.clearAreaDecayPerSec
          : this.config.baseDecayPerSec;
      this.intensity -= decayRate * step;
    }
    this.intensity = clamp(this.intensity, 0, 100);

    const effectiveActive = input.activeEnemies + input.pendingSpawnUnits;
    const wave = this.currentWave;

    // 3. Wave-clear check (budget spent and stragglers cleared)
    if (
      this.state !== "WAVE_CLEAR" &&
      this.remainingBudget <= 0 &&
      effectiveActive <= this.config.stragglerClearThreshold
    ) {
      this.state = "WAVE_CLEAR";
      this.stateTimer = this.config.waveClearDelaySec;
      this.wavesCleared += 1;
      return null;
    }

    // 4. Low-hull mercy breather: immediately enter RELAX if player drops below 35% hull
    if (
      (this.state === "BUILD_UP" || this.state === "PEAK") &&
      input.playerHullFraction > 0 &&
      input.playerHullFraction < this.config.lowHullRelaxThreshold &&
      this.lowHullBreatherCooldown <= 0
    ) {
      this.state = "RELAX";
      this.stateTimer = wave.breatherSeconds;
      this.lowHullBreatherCooldown = wave.breatherSeconds + 16;
      return null;
    }

    // 5. State machine transitions & spawn emission
    switch (this.state) {
      case "WAVE_CLEAR": {
        this.stateTimer = Math.max(0, this.stateTimer - step);
        if (this.stateTimer <= 0) {
          const nextIndex = this.waveIndex + 1;
          const hasNextExplicit =
            this.config.waves !== undefined &&
            nextIndex < this.config.waves.length;
          if (hasNextExplicit || this.config.continuousWaves) {
            this.waveIndex = nextIndex;
            this.currentWave = this.waveForIndex(nextIndex);
            this.remainingBudget = this.currentWave.totalThreatBudget;
            this.state = "BUILD_UP";
            this.stateTimer = 0;
            this.spawnCooldown = 0;
          } else {
            this.completed = true;
          }
        }
        return null;
      }

      case "PEAK": {
        this.stateTimer = Math.max(0, this.stateTimer - step);
        if (this.stateTimer <= 0) {
          this.state = "RELAX";
          this.stateTimer = wave.breatherSeconds;
        }
        return null;
      }

      case "RELAX": {
        this.stateTimer = Math.max(0, this.stateTimer - step);
        if (this.stateTimer <= 0) {
          this.state = "BUILD_UP";
          this.stateTimer = 0;
        }
        return null;
      }

      case "BUILD_UP": {
        if (this.startDelayRemaining > 0) return null;

        if (
          this.intensity >= this.config.peakIntensityThreshold ||
          effectiveActive >= wave.maxActiveEnemies
        ) {
          this.state = "PEAK";
          this.stateTimer = this.config.peakHoldSeconds;
          return null;
        }

        if (this.spawnCooldown > 0 || this.remainingBudget <= 0) {
          return null;
        }

        const template = this.pickTemplate(
          wave.waveNumber,
          this.remainingBudget,
          wave.maxActiveEnemies - effectiveActive,
          input.rng ?? defaultRng,
        );
        if (!template) return null;

        const hitFloor = effectiveActive <= wave.minActiveFloor;
        const fitsCap =
          effectiveActive <= wave.maxActiveEnemies - template.roles.length;

        if (!hitFloor && !fitsCap) return null;

        return {
          waveNumber: wave.waveNumber,
          template,
          priority: hitFloor ? "floor" : "drip",
        };
      }
    }
  }

  private pickTemplate(
    waveNumber: number,
    budget: number,
    openSlots: number,
    rng: () => number,
  ): SquadTemplate | null {
    if (budget <= 0 || openSlots <= 0) return null;

    const eligible: SquadTemplate[] = [];
    let totalWeight = 0;

    for (let i = 0; i < this.config.templates.length; i += 1) {
      const tpl = this.config.templates[i];
      if (tpl.minWave > waveNumber) continue;
      if (tpl.cost > budget) continue;
      if (tpl.roles.length > openSlots) continue;
      // Gently favor higher-tier templates on later waves
      const tierBoost = 1 + Math.max(0, tpl.minWave - 1) * 0.25 * (waveNumber / 4);
      const weight = (tpl.weight ?? 1) * tierBoost;
      eligible.push(tpl);
      totalWeight += weight;
    }

    if (eligible.length > 0) {
      let roll = rng() * totalWeight;
      for (let i = 0; i < eligible.length; i += 1) {
        const tpl = eligible[i];
        const tierBoost =
          1 + Math.max(0, tpl.minWave - 1) * 0.25 * (waveNumber / 4);
        roll -= (tpl.weight ?? 1) * tierBoost;
        if (roll <= 0) return tpl;
      }
      return eligible[eligible.length - 1];
    }

    // Remainder fallback: if remaining budget is smaller than a 3-vehicle squad
    // (e.g. 1-2 points left at wave end), build a matching partial raider team
    // so budget never strands a wave in BUILD_UP forever.
    const count = Math.min(openSlots, Math.min(3, Math.floor(budget)));
    if (count <= 0) return null;
    const roles: WaveSquadRole[] = (
      ["primary", "flank", "suppression"] as const
    ).slice(0, count);
    const vehicleTypes = Array.from({ length: count }, () => "light");
    return {
      id: `remainder-${count}`,
      cost: count,
      roles,
      vehicleTypes,
      minWave: 1,
    };
  }
}
