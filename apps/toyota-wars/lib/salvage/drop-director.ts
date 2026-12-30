// apps/toyota-wars/lib/salvage/drop-director.ts

export const MAX_PICKUPS = 4;
export const PICKUP_LIFETIME_SEC = 50;
export const PICKUP_FADE_TAIL_SEC = 5;
export const REPAIR_COOLDOWN_SEC = 9;
export const MAGNET_TRIGGER_RADIUS = 8.5;
export const COLLECT_DURATION_SEC = 0.28;
export const MAGNET_ARC_HEIGHT = 1.4;
export const AMMO_REFILL_AMOUNT = 35;
export const REPAIR_HULL_FRACTION = 0.2;
export const PITY_DRY_KILLS_THRESHOLD = 3;

export type PickupType = "ammo" | "repair";
export type PickupState = "empty" | "idle" | "collecting";

export interface PickupSlot {
  readonly slot: number;
  state: PickupState;
  type: PickupType;
  amount: number;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  x: number;
  y: number;
  z: number;
  age: number;
  collectProgress: number;
  scale: number;
  alpha: number;
  seq: number;
}

export interface PlayerResourceCondition {
  /** Player hull ratio in [0..1] */
  hpRatio: number;
  /** Player total ammo ratio in [0..1] */
  ammoRatio: number;
  /** Optional unit weight hint (e.g. light scouts have scarcer repair drops) */
  isLightTarget?: boolean;
}

export interface DropWeights {
  none: number;
  ammo: number;
  repair: number;
}

export function computeDropWeights(
  condition: PlayerResourceCondition,
  repairOnCooldown: boolean,
): DropWeights {
  const { hpRatio, ammoRatio, isLightTarget } = condition;
  let none: number;
  let ammo: number;
  let repair: number;

  if (hpRatio < 0.35 && ammoRatio < 0.25) {
    none = 25;
    ammo = 35;
    repair = 40;
  } else if (hpRatio < 0.45) {
    none = 45;
    ammo = 20;
    repair = 35;
  } else if (ammoRatio < 0.35) {
    none = 45;
    ammo = 45;
    repair = 10;
  } else if (hpRatio > 0.75 && ammoRatio > 0.65) {
    none = 85;
    ammo = 10;
    repair = 5;
  } else {
    none = 65;
    ammo = 25;
    repair = 10;
  }

  if (isLightTarget && repair > 5 && hpRatio >= 0.35) {
    const shift = Math.floor((repair - 5) * 0.5);
    repair -= shift;
    none += shift;
  }

  if (repairOnCooldown && repair > 0) {
    none += Math.ceil(repair * 0.65);
    ammo += Math.floor(repair * 0.35);
    repair = 0;
  }

  return { none, ammo, repair };
}

export interface CollectedPickupInfo {
  slot: number;
  type: PickupType;
  amount: number;
  originX: number;
  originY: number;
  originZ: number;
}

/**
 * Pure TS Drop Director with a fixed 4-slot pickup pool, weighted loot table,
 * per-type repair cooldown, critical pity counter, 50s despawn timer, and
 * 0.28s magnetic pull arc interpolation.
 */
export class DropDirector {
  readonly slots: readonly PickupSlot[];
  private lastRepairSpawnSec = -1e6;
  private criticalDryKills = 0;
  private nextSeq = 1;

  constructor(private readonly rng: () => number = Math.random) {
    const pool: PickupSlot[] = [];
    for (let i = 0; i < MAX_PICKUPS; i += 1) {
      pool.push({
        slot: i,
        state: "empty",
        type: "ammo",
        amount: 0,
        spawnX: 0,
        spawnY: 0,
        spawnZ: 0,
        x: 0,
        y: 0,
        z: 0,
        age: 0,
        collectProgress: 0,
        scale: 0,
        alpha: 0,
        seq: 0,
      });
    }
    this.slots = pool;
  }

  clear(): void {
    for (let i = 0; i < this.slots.length; i += 1) {
      const s = this.slots[i];
      s.state = "empty";
      s.age = 0;
      s.collectProgress = 0;
      s.scale = 0;
      s.alpha = 0;
    }
    this.lastRepairSpawnSec = -1e6;
    this.criticalDryKills = 0;
  }

  onEnemyKill(
    x: number,
    y: number,
    z: number,
    condition: PlayerResourceCondition,
    playerMaxHealth: number,
    nowSec: number,
  ): PickupSlot | null {
    const repairOnCooldown =
      nowSec - this.lastRepairSpawnSec < REPAIR_COOLDOWN_SEC;
    const isCritical = condition.hpRatio < 0.4 || condition.ammoRatio < 0.25;

    let rolled: PickupType | null = null;

    if (isCritical && this.criticalDryKills >= PITY_DRY_KILLS_THRESHOLD) {
      // Force the most-needed resource on the 4th kill to prevent unfair death spirals.
      if (condition.hpRatio < 0.4 && (!repairOnCooldown || condition.ammoRatio >= 0.25)) {
        rolled = "repair";
      } else {
        rolled = "ammo";
      }
    } else {
      const weights = computeDropWeights(condition, repairOnCooldown);
      const total = weights.none + weights.ammo + weights.repair;
      const roll = this.rng() * total;
      if (roll < weights.none) {
        rolled = null;
      } else if (roll < weights.none + weights.ammo) {
        rolled = "ammo";
      } else {
        rolled = "repair";
      }
    }

    if (!rolled) {
      if (isCritical) this.criticalDryKills += 1;
      return null;
    }

    this.criticalDryKills = 0;
    if (rolled === "repair") {
      this.lastRepairSpawnSec = nowSec;
    }

    const slot = this.acquireSlot();
    slot.state = "idle";
    slot.type = rolled;
    slot.amount =
      rolled === "ammo"
        ? AMMO_REFILL_AMOUNT
        : Math.max(1, Math.round(playerMaxHealth * REPAIR_HULL_FRACTION));
    slot.spawnX = x;
    slot.spawnY = y;
    slot.spawnZ = z;
    slot.x = x;
    slot.y = y;
    slot.z = z;
    slot.age = 0;
    slot.collectProgress = 0;
    slot.scale = 1;
    slot.alpha = 1;
    slot.seq = this.nextSeq++;
    return slot;
  }

  private acquireSlot(): PickupSlot {
    for (let i = 0; i < this.slots.length; i += 1) {
      if (this.slots[i].state === "empty") return this.slots[i];
    }
    // Recycle oldest idle slot (or oldest slot overall if all are collecting).
    let oldest: PickupSlot = this.slots[0];
    for (let i = 1; i < this.slots.length; i += 1) {
      const candidate = this.slots[i];
      if (
        (oldest.state === "collecting" && candidate.state === "idle") ||
        (candidate.state === oldest.state && candidate.age > oldest.age)
      ) {
        oldest = candidate;
      }
    }
    return oldest;
  }

  step(
    dt: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    canCollectAmmo: boolean,
    canCollectRepair: boolean,
    onCollected: (info: CollectedPickupInfo) => void,
  ): void {
    const triggerRadiusSq = MAGNET_TRIGGER_RADIUS * MAGNET_TRIGGER_RADIUS;

    for (let i = 0; i < this.slots.length; i += 1) {
      const s = this.slots[i];
      if (s.state === "empty") continue;

      if (s.state === "idle") {
        s.age += dt;
        if (s.age >= PICKUP_LIFETIME_SEC) {
          s.state = "empty";
          s.scale = 0;
          s.alpha = 0;
          continue;
        }

        const remaining = PICKUP_LIFETIME_SEC - s.age;
        if (remaining < PICKUP_FADE_TAIL_SEC) {
          const tail = remaining / PICKUP_FADE_TAIL_SEC;
          const pulse = 0.65 + 0.35 * Math.sin(s.age * 10);
          s.alpha = Math.max(0, Math.min(1, tail * pulse));
        } else {
          s.alpha = 1;
        }
        s.scale = 1;

        const useful =
          s.type === "ammo" ? canCollectAmmo : canCollectRepair;
        if (!useful) continue;

        const dx = s.x - playerX;
        const dz = s.z - playerZ;
        if (dx * dx + dz * dz <= triggerRadiusSq) {
          s.state = "collecting";
          s.collectProgress = 0;
        }
        continue;
      }

      // Magnetic pull arc into the player's truck bed (0.28s)
      s.collectProgress += dt / COLLECT_DURATION_SEC;
      if (s.collectProgress >= 1) {
        const originX = s.spawnX;
        const originY = s.spawnY;
        const originZ = s.spawnZ;
        const type = s.type;
        const amount = s.amount;
        s.state = "empty";
        s.scale = 0;
        s.alpha = 0;
        onCollected({
          slot: s.slot,
          type,
          amount,
          originX,
          originY,
          originZ,
        });
        continue;
      }

      const t = s.collectProgress;
      const eased = t * t * (3 - 2 * t);
      const targetY = playerY + 1.15;
      s.x = s.spawnX + (playerX - s.spawnX) * eased;
      s.z = s.spawnZ + (playerZ - s.spawnZ) * eased;
      s.y =
        s.spawnY +
        (targetY - s.spawnY) * eased +
        Math.sin(t * Math.PI) * MAGNET_ARC_HEIGHT;
      s.scale = 1 - 0.85 * eased;
      s.alpha = 1 - 0.6 * eased;
    }
  }
}
