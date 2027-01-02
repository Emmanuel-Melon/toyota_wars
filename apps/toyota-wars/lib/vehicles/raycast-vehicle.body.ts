// apps/toyota-wars/lib/vehicles/raycast-vehicle.body.ts
import * as THREE from "three";
import type {
  TankBodyWorld,
  VehicleDamageModifiers,
} from "@/lib/movement/movement.body";
import type {
  DriveCommand,
  MovementBody,
} from "@/lib/movement/movement.types";
import {
  resolveObstacleMotion,
  resolveObstacleOverlap,
  type ObstacleResolution,
} from "@/lib/movement/movement.obstacles";
import { shortestAngleDiff, wrapAngle } from "@/lib/movement/movement.math";
import { RIDE_HEIGHT } from "./ride-height";
import { createTerrainSuspensionRaycaster } from "./raycast-vehicle.config";
import type {
  RaycastVehicleConfig,
  RaycastWheelState,
  SuspensionRayHit,
  SuspensionRaycaster,
  WheelCorner,
} from "./raycast-vehicle.types";

const SUBSTEP_DT = 1 / 120;
const MAX_SUBSTEPS = 5;
const BRAKE_REVERSE_THRESHOLD = 0.85; // m/s before reverse engages on S/Down
const STOP_CREEP_SPEED = 0.22; // m/s below which coasting settles cleanly
const MAX_ROLL_RAD = (52 * Math.PI) / 180;
const MAX_PITCH_RAD = (46 * Math.PI) / 180;
const MIN_BELLY_CLEARANCE = 0.34;
const OBSTACLE_RESTITUTION = 0.18;
const OBSTACLE_TANGENTIAL_DAMP = 0.78;

const CORNER_INDEX: Record<WheelCorner, number> = {
  FL: 0,
  FR: 1,
  RL: 2,
  RR: 3,
};

type MutableWheelAnchor = {
  key: WheelCorner;
  steers: boolean;
  driven: boolean;
  driveShare: number;
  localX: number;
  localY: number;
  localZ: number;
};

export type GlbWheelMountLike = {
  readonly key: WheelCorner;
  readonly position: readonly [number, number, number];
};

/**
 * 6-DOF rigid-body raycast vehicle solver for desert technicals.
 *
 * Implements:
 * 1. Single rigid body with lowered Center of Mass & box inertia tensor
 * 2. 4-wheel suspension raycasts along chassis local -Y with Hooke's Law + damping + anti-roll
 * 3. World-space tire forces (clamped lateral grip for desert drift + 4WD longitudinal drive/braking)
 * 4. Smoothed, speed-sensitive steering with self-centering & brake-before-reverse logic
 * 5. Full pose (`position`, `quaternion`) + per-wheel telemetry for Three.js visual sync
 *
 * Satisfies `MovementBody` and keeps `position` / `quaternion` as stable mutated-in-place
 * instances so `UnitRegistry`, `PlayerCamera`, `PlayerPresenter`, and HUD consumers work directly.
 */
export class RaycastVehicleBody implements MovementBody {
  // Stable public pose instances (mutated in place, zero allocations)
  private readonly _position = new THREE.Vector3();
  private readonly _quaternion = new THREE.Quaternion();
  private readonly _linearVelocity = new THREE.Vector3();
  private readonly _angularVelocity = new THREE.Vector3();

  // Internal Center-of-Mass world position (physics integrates CoM directly)
  private readonly _comPosition = new THREE.Vector3();
  private readonly _comOffsetLocal = new THREE.Vector3();

  // Precomputed rigid body constants
  private readonly _invMass: number;
  private readonly _invInertiaLocal = new THREE.Vector3();
  private readonly _springStiffness: number;
  private readonly _springDamping: number;
  private readonly _antiRollStiffness: number;
  private readonly _staticWheelLoad: number;

  // Derived scalar state for MovementBody compatibility
  private _heading = 0;
  private _speed = 0;
  private _steerAngle = 0;
  private _wheelRadius: number;
  private _restHubLocalY: number;
  private _wheelAnchors: readonly [
    MutableWheelAnchor,
    MutableWheelAnchor,
    MutableWheelAnchor,
    MutableWheelAnchor,
  ];
  private readonly _wheels: readonly [
    RaycastWheelState,
    RaycastWheelState,
    RaycastWheelState,
    RaycastWheelState,
  ];
  private readonly _wheelHealthFactors: [number, number, number, number] = [
    1, 1, 1, 1,
  ];

  private _damageModifiers: VehicleDamageModifiers = {
    maxSpeedFactor: 1,
    accelerationFactor: 1,
    turnRateFactor: 1,
    tractionFactor: 1,
  };
  private _mobilityBoost = 1;
  private _raycaster: SuspensionRaycaster;

  // Scratch objects (zero hot-loop allocations)
  private readonly _forceAcc = new THREE.Vector3();
  private readonly _torqueAcc = new THREE.Vector3();
  private readonly _chassisForward = new THREE.Vector3();
  private readonly _chassisUp = new THREE.Vector3();
  private readonly _chassisLeft = new THREE.Vector3();
  private readonly _rayDir = new THREE.Vector3();
  private readonly _anchorWorld = new THREE.Vector3();
  private readonly _comOffsetWorld = new THREE.Vector3();
  private readonly _wheelForward = new THREE.Vector3();
  private readonly _wheelRight = new THREE.Vector3();
  private readonly _rContact = new THREE.Vector3();
  private readonly _vContact = new THREE.Vector3();
  private readonly _wheelForce = new THREE.Vector3();
  private readonly _torqueScratch = new THREE.Vector3();
  private readonly _localTorque = new THREE.Vector3();
  private readonly _angularAccel = new THREE.Vector3();
  private readonly _invQuat = new THREE.Quaternion();
  private readonly _steerQuat = new THREE.Quaternion();
  private readonly _eulerScratch = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly _rayHit: SuspensionRayHit = {
    hit: false,
    distance: 0,
    point: new THREE.Vector3(),
    normal: new THREE.Vector3(0, 1, 0),
  };
  private readonly _obstacleResolution: ObstacleResolution = {
    x: 0,
    z: 0,
    normalX: 0,
    normalZ: 0,
    hit: false,
  };

  public fuel: number;

  constructor(
    initialPosition: THREE.Vector3,
    private readonly world: TankBodyWorld,
    initialHeading = 0,
    private readonly config: RaycastVehicleConfig,
    raycaster?: SuspensionRaycaster,
    initialSpeed = 0,
  ) {
    this._raycaster =
      raycaster ?? createTerrainSuspensionRaycaster(world.terrain);
    this._wheelRadius = config.wheelRadius;
    this._comOffsetLocal.set(
      config.comOffset[0],
      config.comOffset[1],
      config.comOffset[2],
    );

    // Mass & box inertia tensor
    const mass = config.mass;
    this._invMass = 1 / mass;
    const [w, h, l] = config.chassisDimensions;
    const ix = (mass * (h * h + l * l)) / 12;
    const iy = (mass * (w * w + l * l)) / 12;
    const iz = ((mass * (w * w + h * h)) / 12) * config.rollInertiaScale;
    this._invInertiaLocal.set(1 / ix, 1 / iy, 1 / iz);

    // Hooke's Law suspension tuned to sit at RIDE_HEIGHT in static equilibrium
    this._staticWheelLoad = (mass * config.gravity) / 4;
    this._springStiffness = this._staticWheelLoad / config.targetStaticSag;
    const cornerMass = mass / 4;
    const criticalDamping =
      2 * Math.sqrt(this._springStiffness * cornerMass);
    this._springDamping = config.dampingRatio * criticalDamping;
    this._antiRollStiffness = this._springStiffness * config.antiRollRatio;

    // Anchor Y places static equilibrium exactly at chassisY = terrainY + RIDE_HEIGHT
    const anchorY = this.computeAnchorLocalY(this._wheelRadius);
    this._restHubLocalY = this._wheelRadius - RIDE_HEIGHT;

    this._wheelAnchors = [
      { ...config.wheels[0], localY: anchorY },
      { ...config.wheels[1], localY: anchorY },
      { ...config.wheels[2], localY: anchorY },
      { ...config.wheels[3], localY: anchorY },
    ];

    this._wheels = [
      createWheelState(config.wheels[0]),
      createWheelState(config.wheels[1]),
      createWheelState(config.wheels[2]),
      createWheelState(config.wheels[3]),
    ];

    this.fuel = config.movement.fuel.maxFuel;
    this.reset(initialPosition, initialHeading);
    if (Math.abs(initialSpeed) > 1e-3) {
      const clampedInit = THREE.MathUtils.clamp(
        initialSpeed,
        -config.movement.maxReverseSpeed,
        config.movement.maxSpeed,
      );
      this._chassisForward.set(0, 0, 1).applyQuaternion(this._quaternion);
      this._linearVelocity
        .copy(this._chassisForward)
        .multiplyScalar(clampedInit);
      this._speed = clampedInit;
    }
  }

  private computeAnchorLocalY(wheelRadius: number): number {
    return (
      wheelRadius +
      this.config.suspensionRestLength -
      this.config.targetStaticSag -
      RIDE_HEIGHT
    );
  }

  get position(): Readonly<THREE.Vector3> {
    return this._position;
  }

  get quaternion(): Readonly<THREE.Quaternion> {
    return this._quaternion;
  }

  get linearVelocity(): Readonly<THREE.Vector3> {
    return this._linearVelocity;
  }

  get angularVelocity(): Readonly<THREE.Vector3> {
    return this._angularVelocity;
  }

  get heading(): number {
    return this._heading;
  }

  get speed(): number {
    return this._speed;
  }

  get maxSpeed(): number {
    return this.config.movement.maxSpeed;
  }

  get steerAngle(): number {
    return this._steerAngle;
  }

  get wheelRadius(): number {
    return this._wheelRadius;
  }

  get wheels(): readonly [
    RaycastWheelState,
    RaycastWheelState,
    RaycastWheelState,
    RaycastWheelState,
  ] {
    return this._wheels;
  }

  get damageModifiers(): Readonly<VehicleDamageModifiers> {
    return this._damageModifiers;
  }

  get speedKmh(): number {
    return this._speed * 3.6;
  }

  get speedMph(): number {
    return this._speed * 2.23694;
  }

  setDamageModifiers(modifiers: VehicleDamageModifiers): void {
    this._damageModifiers = { ...modifiers };
  }

  /** Optional per-wheel grip/drive health multipliers [FL, FR, RL, RR] in [0, 1]. */
  setWheelHealthFactors(
    fl: number,
    fr: number,
    rl: number,
    rr: number,
  ): void {
    this._wheelHealthFactors[0] = THREE.MathUtils.clamp(fl, 0, 1);
    this._wheelHealthFactors[1] = THREE.MathUtils.clamp(fr, 0, 1);
    this._wheelHealthFactors[2] = THREE.MathUtils.clamp(rl, 0, 1);
    this._wheelHealthFactors[3] = THREE.MathUtils.clamp(rr, 0, 1);
  }

  setMobilityBoost(factor: number): void {
    this._mobilityBoost = THREE.MathUtils.clamp(factor, 0.5, 1.4);
  }

  /**
   * Calibrates wheel anchor X/Z positions and tire radius to match the loaded
   * GLB chassis wheel mounts so physics raycasts align 1:1 with visual hubs.
   */
  syncWheelGeometry(
    mounts: readonly GlbWheelMountLike[],
    glbWheelRadius: number,
    scale: number,
  ): void {
    if (scale <= 0 || glbWheelRadius <= 0) return;
    const effectiveRadius = glbWheelRadius * scale;
    this._wheelRadius = effectiveRadius;
    this._restHubLocalY = effectiveRadius - RIDE_HEIGHT;
    const anchorY = this.computeAnchorLocalY(effectiveRadius);

    for (let i = 0; i < mounts.length; i += 1) {
      const m = mounts[i];
      const idx = CORNER_INDEX[m.key];
      const anchor = this._wheelAnchors[idx];
      if (!anchor) continue;
      anchor.localX = m.position[0] * scale;
      anchor.localY = anchorY;
      anchor.localZ = m.position[2] * scale;
    }
  }

  reset(position: THREE.Vector3, heading: number): void {
    const terrain = this.world.terrain;
    const x = position.x;
    const z = position.z;
    const y = terrain.getHeight(x, z) + RIDE_HEIGHT;

    this._position.set(x, y, z);
    this._heading = wrapAngle(heading);

    // Align initial pitch & roll with local terrain slope so the truck settles calmly
    const fx = Math.sin(this._heading);
    const fz = Math.cos(this._heading);
    const lx = Math.cos(this._heading);
    const lz = -Math.sin(this._heading);
    const hF = terrain.getHeight(x + fx * 1.4, z + fz * 1.4);
    const hB = terrain.getHeight(x - fx * 1.4, z - fz * 1.4);
    const hL = terrain.getHeight(x + lx * 0.9, z + lz * 0.9);
    const hR = terrain.getHeight(x - lx * 0.9, z - lz * 0.9);
    const pitch = -Math.atan2(hF - hB, 2.8);
    const roll = Math.atan2(hL - hR, 1.8);

    this._eulerScratch.set(pitch, this._heading, roll, "YXZ");
    this._quaternion.setFromEuler(this._eulerScratch);
    this._linearVelocity.set(0, 0, 0);
    this._angularVelocity.set(0, 0, 0);
    this._speed = 0;
    this._steerAngle = 0;

    // Sync internal CoM from chassis position
    this._comOffsetWorld
      .copy(this._comOffsetLocal)
      .applyQuaternion(this._quaternion);
    this._comPosition.copy(this._position).add(this._comOffsetWorld);

    for (let i = 0; i < 4; i += 1) {
      const wheel = this._wheels[i];
      wheel.grounded = true;
      wheel.compression = this.config.targetStaticSag;
      wheel.hitDistance =
        this.config.suspensionRestLength -
        this.config.targetStaticSag +
        this._wheelRadius;
      wheel.suspensionOffset = 0;
      wheel.steerAngle = 0;
      wheel.lateralSlip = 0;
      wheel.forwardSpeed = 0;
      wheel.suspensionForce = this._staticWheelLoad;
      wheel.worldContact.set(x, y - RIDE_HEIGHT, z);
    }
  }

  halt(): void {
    this._linearVelocity.set(0, 0, 0);
    this._angularVelocity.set(0, 0, 0);
    this._speed = 0;
  }

  /** Horizontal separation offset (used by collision system). */
  nudge(dx: number, dz: number): void {
    this._comPosition.x += dx;
    this._comPosition.z += dz;
    this.syncChassisFromCom();
    this.resolveWorldBoundsAndObstacles(undefined, undefined);
  }

  /** Applies a horizontal velocity impulse (m/s delta) from vehicle collisions. */
  applyImpulseXZ(dvx: number, dvz: number): void {
    this._linearVelocity.x += dvx;
    this._linearVelocity.z += dvz;
  }

  step(command: DriveCommand, dt: number): void {
    if (dt <= 0) return;

    const clampedDt = Math.min(dt, 0.1);
    const steps = Math.min(
      MAX_SUBSTEPS,
      Math.max(1, Math.ceil(clampedDt / SUBSTEP_DT)),
    );
    const subDt = clampedDt / steps;

    // Update fuel once per frame
    const fuelCfg = this.config.movement.fuel;
    let outOfFuel = false;
    if (this.fuel > 0) {
      const consumption =
        (Math.abs(command.throttle) > 0.01
          ? fuelCfg.consumptionRate * Math.abs(command.throttle)
          : fuelCfg.idleConsumptionRate) * clampedDt;
      this.fuel = Math.max(0, this.fuel - consumption);
    } else if (fuelCfg.consumptionRate > 0) {
      outOfFuel = true;
    }

    const effectiveThrottle = outOfFuel
      ? 0
      : THREE.MathUtils.clamp(command.throttle, -1, 1);

    for (let s = 0; s < steps; s += 1) {
      this.stepSubstep(command, effectiveThrottle, subDt);
    }
  }

  private stepSubstep(
    command: DriveCommand,
    rawThrottle: number,
    dt: number,
  ): void {
    const cfg = this.config;
    const damage = this._damageModifiers;
    const boost = this._mobilityBoost;
    const effectiveMaxSpeed = Math.max(
      1,
      cfg.movement.maxSpeed * damage.maxSpeedFactor * boost,
    );
    const effectiveMaxReverse = Math.max(
      1,
      cfg.movement.maxReverseSpeed * damage.maxSpeedFactor,
    );

    // 1. Refresh chassis world basis vectors (+Z forward, +Y up, +X left)
    this._chassisForward.set(0, 0, 1).applyQuaternion(this._quaternion);
    this._chassisUp.set(0, 1, 0).applyQuaternion(this._quaternion);
    this._chassisLeft.set(1, 0, 0).applyQuaternion(this._quaternion);

    // Signed longitudinal chassis speed
    const forwardSpeed = this._linearVelocity.dot(this._chassisForward);
    this._speed = forwardSpeed;

    // 2. Input Layer: Speed-sensitive clamping + smoothed steering & self-centering
    const speedRatio = THREE.MathUtils.clamp(
      Math.abs(forwardSpeed) / effectiveMaxSpeed,
      0,
      1,
    );
    const maxSteerRad = THREE.MathUtils.lerp(
      cfg.maxSteerLowSpeedRad,
      cfg.maxSteerHighSpeedRad,
      Math.pow(speedRatio, 0.85),
    );

    let steerInput = 0;
    if (command.desiredHeading !== null) {
      // Yaw-rate-damped PD autopilot steering prevents high-speed S-curve weaving
      // and inverts wheel lock when reversing so the nose swings onto desiredHeading.
      const diff = shortestAngleDiff(this._heading, command.desiredHeading);
      const yawRate = this._angularVelocity.y;
      const headingKp = 1.85;
      const yawKd = 0.32;
      const pdSteer = -(diff * headingKp - yawRate * yawKd);
      const reverseSign = forwardSpeed < -0.4 ? -1 : 1;
      steerInput = THREE.MathUtils.clamp(pdSteer * reverseSign, -1, 1);
    } else {
      steerInput = THREE.MathUtils.clamp(command.steer, -1, 1);
    }

    // Positive command.steer = turn right = negative rotation around +Y
    const targetSteerAngle = -steerInput * maxSteerRad;
    const isCentering = Math.abs(steerInput) < 0.01;
    const steerRate =
      (isCentering ? cfg.steerReturnRate : cfg.steerTurnRate) *
      Math.max(0.4, damage.turnRateFactor);
    this._steerAngle = THREE.MathUtils.damp(
      this._steerAngle,
      targetSteerAngle,
      steerRate,
      dt,
    );
    if (isCentering && Math.abs(this._steerAngle) < 1e-4) {
      this._steerAngle = 0;
    }

    // 3. Brake vs. Reverse vs. Closed-Loop Speed-Match resolution
    let driveInput = 0; // [-1, 1] signed drive effort
    let brakeInput = 0; // [0, 1] active service braking
    const explicitSpeed = command.targetSpeed;
    if (command.brake === true) {
      brakeInput = 1;
    } else if (
      explicitSpeed !== undefined &&
      explicitSpeed !== null &&
      rawThrottle >= -0.02
    ) {
      // Exact speed-matching controller (used by escort allies to hold formation pace)
      const clampedTarget = THREE.MathUtils.clamp(
        explicitSpeed,
        0,
        effectiveMaxSpeed,
      );
      if (clampedTarget <= 0.25) {
        brakeInput = 0.8;
      } else {
        const speedErr = clampedTarget - forwardSpeed;
        if (speedErr >= -0.6) {
          const targetFrac = clampedTarget / effectiveMaxSpeed;
          const steadyCruise = 0.08 + 0.52 * Math.pow(targetFrac, 1.5);
          driveInput = THREE.MathUtils.clamp(
            steadyCruise + speedErr / 4.2,
            0,
            1,
          );
        } else {
          brakeInput = THREE.MathUtils.clamp((-speedErr - 0.4) / 5.5, 0, 1);
        }
      }
    } else if (rawThrottle < -0.05) {
      if (forwardSpeed > BRAKE_REVERSE_THRESHOLD) {
        brakeInput = -rawThrottle;
      } else {
        driveInput = rawThrottle;
      }
    } else if (rawThrottle > 0.05) {
      if (forwardSpeed < -BRAKE_REVERSE_THRESHOLD) {
        brakeInput = rawThrottle;
      } else {
        driveInput = rawThrottle;
      }
    }

    // 4. Accumulate forces & torques (gravity acts at CoM -> zero torque)
    this._forceAcc.set(0, -cfg.mass * cfg.gravity, 0);
    this._torqueAcc.set(0, 0, 0);

    const restLength = cfg.suspensionRestLength;
    const wheelRadius = this._wheelRadius;
    const maxRayLength = restLength + wheelRadius;
    this._rayDir.copy(this._chassisUp).negate();

    // Pass A: Suspension raycasts + spring-damper vertical forces
    let groundedCount = 0;
    for (let i = 0; i < 4; i += 1) {
      const anchor = this._wheelAnchors[i];
      const wheel = this._wheels[i];
      wheel.steerAngle = anchor.steers ? this._steerAngle : 0;

      // World-space wheel anchor position
      this._anchorWorld
        .copy(this._position)
        .addScaledVector(this._chassisLeft, anchor.localX)
        .addScaledVector(this._chassisUp, anchor.localY)
        .addScaledVector(this._chassisForward, anchor.localZ);

      const hit = this._raycaster.castRay(
        this._anchorWorld,
        this._rayDir,
        maxRayLength,
        this._rayHit,
      );

      if (!hit) {
        wheel.grounded = false;
        wheel.compression = 0;
        wheel.hitDistance = maxRayLength;
        wheel.suspensionForce = 0;
        wheel.lateralSlip = 0;
        wheel.forwardSpeed = forwardSpeed;
        wheel.suspensionOffset =
          anchor.localY - restLength - this._restHubLocalY;
        wheel.worldContact
          .copy(this._anchorWorld)
          .addScaledVector(this._rayDir, maxRayLength);
        wheel.spinAngle += (forwardSpeed * dt) / Math.max(0.1, wheelRadius);
        continue;
      }

      groundedCount += 1;
      wheel.grounded = true;
      wheel.hitDistance = this._rayHit.distance;
      wheel.worldContact.copy(this._rayHit.point);

      const rawCompression = restLength - (this._rayHit.distance - wheelRadius);
      const compression = THREE.MathUtils.clamp(rawCompression, 0, restLength);
      wheel.compression = compression;

      // Wheel hub local Y = anchorY - (hitDistance - wheelRadius)
      // Visual offset relative to static equilibrium hub height:
      const hubLocalY = anchor.localY - (this._rayHit.distance - wheelRadius);
      wheel.suspensionOffset = THREE.MathUtils.clamp(
        hubLocalY - this._restHubLocalY,
        -cfg.targetStaticSag - 0.04,
        restLength - cfg.targetStaticSag + 0.08,
      );

      // Velocity of the chassis at this wheel's world contact point: v + w × r
      this._rContact.copy(wheel.worldContact).sub(this._comPosition);
      this._vContact
        .crossVectors(this._angularVelocity, this._rContact)
        .add(this._linearVelocity);

      // Vertical velocity along chassis Up (+ = moving away from ground, - = compressing)
      const vVertical = this._vContact.dot(this._chassisUp);

      // Hooke's Law + damper: F = k * compression - c * v_vertical (push-only)
      let fSusp =
        this._springStiffness * compression - this._springDamping * vVertical;

      // Progressive bump-stop if suspension nears full bottom-out
      if (rawCompression > restLength * 0.92) {
        const excess = rawCompression - restLength * 0.92;
        fSusp +=
          this._springStiffness * 2.5 * excess +
          Math.max(0, -vVertical) * this._springDamping * 0.8;
      }

      fSusp = Math.max(0, fSusp);
      wheel.suspensionForce = fSusp;
    }

    // Anti-roll bar coupling across front (0,1) and rear (2,3) axles
    this.applyAntiRollPair(0, 1);
    this.applyAntiRollPair(2, 3);

    // Pass B: Apply suspension + tire lateral & longitudinal forces for grounded wheels
    const cornerMass = cfg.mass / 4;
    const highSpeedRearTaper = THREE.MathUtils.lerp(
      1,
      cfg.highSpeedRearGripFactor,
      speedRatio * speedRatio,
    );

    for (let i = 0; i < 4; i += 1) {
      const wheel = this._wheels[i];
      if (!wheel.grounded) continue;

      const anchor = this._wheelAnchors[i];
      const wheelHealth = this._wheelHealthFactors[i];
      const fSusp = wheel.suspensionForce;

      // Contact offset relative to lowered CoM
      this._rContact.copy(wheel.worldContact).sub(this._comPosition);
      this._vContact
        .crossVectors(this._angularVelocity, this._rContact)
        .add(this._linearVelocity);

      // Wheel world-space Forward & Right vectors (front rotated around chassis Up by steerAngle)
      if (anchor.steers && Math.abs(wheel.steerAngle) > 1e-5) {
        this._steerQuat.setFromAxisAngle(this._chassisUp, wheel.steerAngle);
        this._wheelForward
          .copy(this._chassisForward)
          .applyQuaternion(this._steerQuat);
      } else {
        this._wheelForward.copy(this._chassisForward);
      }
      // In Three.js (+Z fwd, +Y up), forward × up points to driver's right (-X)
      this._wheelRight
        .crossVectors(this._wheelForward, this._chassisUp)
        .normalize();

      const vForward = this._vContact.dot(this._wheelForward);
      const vSide = this._vContact.dot(this._wheelRight);
      wheel.forwardSpeed = vForward;
      wheel.lateralSlip = vSide;
      wheel.spinAngle += (vForward * dt) / Math.max(0.1, wheelRadius);

      // --- 3a. Lateral Grip (Turning & Controlled Desert Sand Drift) ---
      const loadFactor = THREE.MathUtils.clamp(
        fSusp / Math.max(1, this._staticWheelLoad),
        0.2,
        1.85,
      );
      const traction =
        damage.tractionFactor * (0.25 + 0.75 * wheelHealth);
      const isFront = anchor.steers;
      const latStiffness = isFront
        ? cfg.lateralStiffnessFront
        : cfg.lateralStiffnessRear;
      let maxLatGrip =
        (isFront
          ? cfg.lateralGripFront
          : cfg.lateralGripRear * highSpeedRearTaper) *
        this._staticWheelLoad *
        loadFactor *
        traction;

      // Slight combined-slip reduction on rear under full throttle encourages desert power-slides
      if (!isFront && Math.abs(driveInput) > 0.65) {
        maxLatGrip *= 0.88;
      }

      // Opposing lateral force, bounded by single-substep momentum cancel to prevent jitter at rest
      const maxCancelForce = (Math.abs(vSide) * cornerMass) / dt;
      const rawLatForce = -vSide * latStiffness * cornerMass;
      const clampedLatForce = THREE.MathUtils.clamp(
        rawLatForce,
        -Math.min(maxLatGrip, maxCancelForce),
        Math.min(maxLatGrip, maxCancelForce),
      );

      // --- 3b. Longitudinal Drive (4WD Throttle, Coast Drag, Braking & Reverse) ---
      let fLong = 0;

      if (brakeInput > 0.01) {
        const brakeForce =
          cfg.mass *
          cfg.brakingDeceleration *
          0.25 *
          brakeInput *
          traction;
        const maxStopForce = (Math.abs(vForward) * cornerMass) / dt;
        fLong =
          -Math.sign(vForward) * Math.min(brakeForce, maxStopForce);
      } else if (anchor.driven && Math.abs(driveInput) > 0.01) {
        const driveAccel =
          cfg.launchAcceleration *
          damage.accelerationFactor *
          boost *
          (0.2 + 0.8 * wheelHealth);

        if (driveInput > 0) {
          const speedFraction = THREE.MathUtils.clamp(
            Math.max(0, vForward) / effectiveMaxSpeed,
            0,
            1,
          );
          const torqueCurve = Math.max(0, 1 - Math.pow(speedFraction, 1.7));
          fLong =
            cfg.mass * driveAccel * anchor.driveShare * driveInput * torqueCurve;
          // Gentle overspeed limiter if going downhill above maxSpeed
          if (vForward > effectiveMaxSpeed) {
            fLong = -(vForward - effectiveMaxSpeed) * cornerMass * 2.5;
          }
        } else {
          const revFraction = THREE.MathUtils.clamp(
            Math.max(0, -vForward) / effectiveMaxReverse,
            0,
            1,
          );
          const torqueCurve = Math.max(0, 1 - Math.pow(revFraction, 1.5));
          fLong =
            cfg.mass *
            driveAccel *
            0.65 *
            anchor.driveShare *
            driveInput *
            torqueCurve;
          if (vForward < -effectiveMaxReverse) {
            fLong = (-effectiveMaxReverse - vForward) * cornerMass * 2.5;
          }
        }
      } else {
        // Coasting: rolling resistance + clean low-speed settle
        const coastDrag =
          -vForward * cfg.rollingDrag * cornerMass * (1 + 2.5 * (1 - speedRatio));
        const maxStopForce = (Math.abs(vForward) * cornerMass) / dt;
        fLong = THREE.MathUtils.clamp(coastDrag, -maxStopForce, maxStopForce);
      }

      // Combine suspension (along chassisUp) + tire lateral + tire longitudinal
      this._wheelForce
        .copy(this._chassisUp)
        .multiplyScalar(fSusp)
        .addScaledVector(this._wheelRight, clampedLatForce)
        .addScaledVector(this._wheelForward, fLong);

      this._forceAcc.add(this._wheelForce);
      this._torqueScratch.crossVectors(this._rContact, this._wheelForce);
      this._torqueAcc.add(this._torqueScratch);
    }

    // Aerodynamic drag (applied at CoM)
    const speedSq = this._linearVelocity.lengthSq();
    if (speedSq > 1e-4) {
      const speedMag = Math.sqrt(speedSq);
      const aeroMag = cfg.aeroDrag * cfg.mass * speedMag;
      this._forceAcc.addScaledVector(this._linearVelocity, -aeroMag);
    }

    // 5. Semi-implicit Euler integration (linear & angular)
    const prevX = this._position.x;
    const prevZ = this._position.z;

    this._linearVelocity.addScaledVector(this._forceAcc, this._invMass * dt);

    // Local-space inverse inertia tensor torque application
    this._invQuat.copy(this._quaternion).invert();
    this._localTorque.copy(this._torqueAcc).applyQuaternion(this._invQuat);
    this._angularAccel
      .set(
        this._localTorque.x * this._invInertiaLocal.x,
        this._localTorque.y * this._invInertiaLocal.y,
        this._localTorque.z * this._invInertiaLocal.z,
      )
      .applyQuaternion(this._quaternion);
    this._angularVelocity.addScaledVector(this._angularAccel, dt);

    // Angular damping (slightly stronger when grounded for crisp, jitter-free chassis)
    const angDamp = Math.exp(
      -(groundedCount > 0 ? cfg.angularDamping : cfg.angularDamping * 0.45) *
        dt,
    );
    this._angularVelocity.multiplyScalar(angDamp);

    // Clean low-speed parking settle when no drive input is held
    if (
      groundedCount >= 3 &&
      Math.abs(driveInput) < 0.01 &&
      (brakeInput > 0.01 ||
        this._linearVelocity.x * this._linearVelocity.x +
          this._linearVelocity.z * this._linearVelocity.z <
          STOP_CREEP_SPEED * STOP_CREEP_SPEED)
    ) {
      const settle = Math.exp(-(brakeInput > 0.01 ? 12 : 6) * dt);
      this._linearVelocity.x *= settle;
      this._linearVelocity.z *= settle;
      this._angularVelocity.y *= settle;
    }

    // Advance CoM position
    this._comPosition.addScaledVector(this._linearVelocity, dt);

    // Integrate orientation quaternion: dq = 0.5 * (0, wx, wy, wz) * q * dt
    const halfDt = 0.5 * dt;
    const wx = this._angularVelocity.x;
    const wy = this._angularVelocity.y;
    const wz = this._angularVelocity.z;
    const qx = this._quaternion.x;
    const qy = this._quaternion.y;
    const qz = this._quaternion.z;
    const qw = this._quaternion.w;
    this._quaternion
      .set(
        qx + (wx * qw + wy * qz - wz * qy) * halfDt,
        qy + (wy * qw + wz * qx - wx * qz) * halfDt,
        qz + (wz * qw + wx * qy - wy * qx) * halfDt,
        qw + (-wx * qx - wy * qy - wz * qz) * halfDt,
      )
      .normalize();

    // Safeguard against extreme roll/pitch lockups on violent impacts
    this.enforceAttitudeGuard();

    // Update chassis position from CoM, then enforce terrain belly floor + obstacles
    this.syncChassisFromCom();
    this.enforceBellyGroundClamp();
    this.resolveWorldBoundsAndObstacles(prevX, prevZ);

    // Refresh derived heading & signed forward speed
    this._chassisForward.set(0, 0, 1).applyQuaternion(this._quaternion);
    this._heading = wrapAngle(
      Math.atan2(this._chassisForward.x, this._chassisForward.z),
    );
    this._speed = this._linearVelocity.dot(this._chassisForward);
  }

  private applyAntiRollPair(leftIdx: number, rightIdx: number): void {
    const left = this._wheels[leftIdx];
    const right = this._wheels[rightIdx];
    if (!left.grounded || !right.grounded) return;
    const antiRollForce =
      (left.compression - right.compression) * this._antiRollStiffness;
    left.suspensionForce = Math.max(0, left.suspensionForce + antiRollForce);
    right.suspensionForce = Math.max(0, right.suspensionForce - antiRollForce);
  }

  private syncChassisFromCom(): void {
    this._comOffsetWorld
      .copy(this._comOffsetLocal)
      .applyQuaternion(this._quaternion);
    this._position.copy(this._comPosition).sub(this._comOffsetWorld);
  }

  private enforceAttitudeGuard(): void {
    this._eulerScratch.setFromQuaternion(this._quaternion, "YXZ");
    let clamped = false;
    if (this._eulerScratch.x > MAX_PITCH_RAD) {
      this._eulerScratch.x = MAX_PITCH_RAD;
      clamped = true;
    } else if (this._eulerScratch.x < -MAX_PITCH_RAD) {
      this._eulerScratch.x = -MAX_PITCH_RAD;
      clamped = true;
    }
    if (this._eulerScratch.z > MAX_ROLL_RAD) {
      this._eulerScratch.z = MAX_ROLL_RAD;
      clamped = true;
    } else if (this._eulerScratch.z < -MAX_ROLL_RAD) {
      this._eulerScratch.z = -MAX_ROLL_RAD;
      clamped = true;
    }
    if (clamped) {
      this._quaternion.setFromEuler(this._eulerScratch);
      this._angularVelocity.x *= 0.35;
      this._angularVelocity.z *= 0.35;
    }
  }

  private enforceBellyGroundClamp(): void {
    const groundY = this.world.terrain.getHeight(
      this._position.x,
      this._position.z,
    );
    const minY = groundY + MIN_BELLY_CLEARANCE;
    if (this._position.y < minY) {
      const lift = minY - this._position.y;
      this._position.y = minY;
      this._comPosition.y += lift;
      if (this._linearVelocity.y < 0) {
        this._linearVelocity.y = 0;
      }
    }
  }

  private resolveWorldBoundsAndObstacles(
    previousX?: number,
    previousZ?: number,
  ): void {
    const radius = this.config.movement.radius;
    const bound = this.world.bound - radius;
    let dx = 0;
    let dz = 0;

    if (this._position.x < -bound) {
      dx = -bound - this._position.x;
      if (this._linearVelocity.x < 0) this._linearVelocity.x *= -0.15;
    } else if (this._position.x > bound) {
      dx = bound - this._position.x;
      if (this._linearVelocity.x > 0) this._linearVelocity.x *= -0.15;
    }

    if (this._position.z < -bound) {
      dz = -bound - this._position.z;
      if (this._linearVelocity.z < 0) this._linearVelocity.z *= -0.15;
    } else if (this._position.z > bound) {
      dz = bound - this._position.z;
      if (this._linearVelocity.z > 0) this._linearVelocity.z *= -0.15;
    }

    if (dx !== 0 || dz !== 0) {
      this._position.x += dx;
      this._position.z += dz;
      this._comPosition.x += dx;
      this._comPosition.z += dz;
    }

    const obstacles = this.world.obstacles;
    if (!obstacles || obstacles.length === 0) return;

    const resolution = this._obstacleResolution;
    const beforeX = this._position.x;
    const beforeZ = this._position.z;
    const hit =
      previousX !== undefined && previousZ !== undefined
        ? resolveObstacleMotion(
            previousX,
            previousZ,
            this._position.x,
            this._position.z,
            radius,
            obstacles,
            resolution,
          )
        : resolveObstacleOverlap(
            this._position.x,
            this._position.z,
            radius,
            obstacles,
            resolution,
          );

    if (!hit) return;

    const corrX = resolution.x - beforeX;
    const corrZ = resolution.z - beforeZ;
    this._position.x = resolution.x;
    this._position.z = resolution.z;
    this._comPosition.x += corrX;
    this._comPosition.z += corrZ;

    // Reflect/damp velocity component going into the obstacle normal
    const nx = resolution.normalX;
    const nz = resolution.normalZ;
    const vn = this._linearVelocity.x * nx + this._linearVelocity.z * nz;
    if (vn < 0) {
      const tx = -nz;
      const tz = nx;
      const vt = this._linearVelocity.x * tx + this._linearVelocity.z * tz;
      const newVn = -vn * OBSTACLE_RESTITUTION;
      const newVt = vt * OBSTACLE_TANGENTIAL_DAMP;
      this._linearVelocity.x = nx * newVn + tx * newVt;
      this._linearVelocity.z = nz * newVn + tz * newVt;
      this._angularVelocity.y *= 0.6;
    }
  }
}

function createWheelState(anchor: {
  readonly key: WheelCorner;
  readonly steers: boolean;
  readonly driven: boolean;
}): RaycastWheelState {
  return {
    key: anchor.key,
    steers: anchor.steers,
    driven: anchor.driven,
    grounded: true,
    compression: 0,
    hitDistance: 0,
    suspensionOffset: 0,
    steerAngle: 0,
    spinAngle: 0,
    lateralSlip: 0,
    forwardSpeed: 0,
    suspensionForce: 0,
    worldContact: new THREE.Vector3(),
  };
}

export function createRaycastVehicleBody(
  position: THREE.Vector3,
  heading: number,
  world: TankBodyWorld,
  config: RaycastVehicleConfig,
  raycaster?: SuspensionRaycaster,
  initialSpeed = 0,
): RaycastVehicleBody {
  return new RaycastVehicleBody(
    position,
    world,
    heading,
    config,
    raycaster,
    initialSpeed,
  );
}
