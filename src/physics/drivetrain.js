/**
 * Authentic 660cc 3-cylinder Kei Truck (軽トラ 5MT + R) Drivetrain & Vehicle Dynamics
 *
 * Physics foundation (240Hz sub-stepped):
 *  - Engine flywheel angular velocity (omegaE) and Transmission input shaft angular velocity (omegaIn)
 *    are coupled through a dry single-plate friction clutch with torque capacity T_cMax(clutchPedal).
 *  - Clutch torque T_c = clamp(k_slip * (omegaE - omegaIn), -T_cMax, +T_cMax)
 *  - Engine equation:  J_e * d(omegaE)/dt = T_combustion(rpm, throttle) + T_iacv(rpm) - T_pumping(rpm) - T_c
 *  - Vehicle equation: m * dv/dt = F_drive(T_c, gear) + F_gravity(slope) + F_brake + F_aero + F_roll
 */

export const GEAR_RATIOS = Object.freeze({
  [-1]: -4.15,
  0: 0,
  1: 4.47,
  2: 2.58,
  3: 1.66,
  4: 1.14,
  5: 0.87,
});

export const DRIVETRAIN_CONSTANTS = Object.freeze({
  finalDrive: 5.375,
  tireRadius: 0.265,         // 145R12 kei truck tire (m)
  vehicleMass: 820,          // kg (kei truck + driver + Haruka + cargo)
  wheelbase: 1.90,           // m (authentic kei truck wheelbase)
  maxSteerAngle: 0.62,       // ~35.5 deg front lock -> ~3.8m turning radius
  flywheelInertia: 0.145,    // kg*m^2 (snappy 660cc 3-cyl)
  idleRpm: 900,
  stallRpm: 420,
  redlineRpm: 7000,
  revLimiterRpm: 7350,
  overRevRpm: 7650,
  clutchPeakTorque: 125,     // N*m (~1.9x stock peak torque: stalls on dump, smooth in bite zone)
  clutchShiftMinPedal: 0.62, // must depress clutch >= 62% to shift cleanly in Real MT
  biteStartPedal: 0.76,      // clutch begins biting as pedal rises past 76%
  biteFullPedal: 0.20,       // clutch fully clamped when pedal rises past 20%
  drivetrainEfficiency: 0.89,
});

const RPM_TO_RAD = (Math.PI * 2) / 60;
const RAD_TO_RPM = 60 / (Math.PI * 2);

export function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Diaphragm + marcel cushion-spring clutch clamping factor:
 * clutchPedal = 1.0 (floored) -> 0.0 (disengaged)
 * clutchPedal = 0.50 (mid-bite) -> ~0.20 (controllable half-clutch window!)
 * clutchPedal = 0.0 (released) -> 1.0 (fully clamped)
 */
export function computeClutchClamping(clutchPedal) {
  const { biteStartPedal, biteFullPedal } = DRIVETRAIN_CONSTANTS;
  const t = (biteStartPedal - clutchPedal) / (biteStartPedal - biteFullPedal);
  const s = smoothstep(t);
  return Math.pow(s, 2.25);
}

/**
 * 660cc 3-cyl NA Kei Truck peak torque curve (N*m), tuned for torquey low-mid commercial use.
 */
export function enginePeakTorque(rpm, engineUpgradeLevel = 0) {
  const bonus = 1 + engineUpgradeLevel * 0.15;
  if (rpm < 300) return 0;
  const norm = (rpm - 4200) / 3800;
  const base = 66 * (1 - 0.28 * norm * norm);
  const lowRollOff = smoothstep((rpm - 260) / 560);
  const highRollOff = rpm > 6500 ? Math.max(0.28, 1 - (rpm - 6500) / 1600) : 1;
  return Math.max(16, base) * lowRollOff * highRollOff * bonus;
}

/**
 * Internal pumping + mechanical friction torque (opposes rotation -> authentic engine braking).
 */
export function engineFrictionTorque(rpm) {
  if (rpm <= 10) return 0;
  return 6.5 + (rpm / 1000) * 3.1 + (rpm / 7000) * (rpm / 7000) * 6.0;
}

/**
 * Closed-loop Idle Air Control Valve (IACV) torque.
 * Sustains rock-solid ~900 RPM idle and allows gentle 1st-gear idle creep if clutch is feathered carefully,
 * but is capped so dumping the clutch or high-gear/uphill launches without throttle still stall!
 */
export function idleControlTorque(rpm, throttle) {
  if (rpm < DRIVETRAIN_CONSTANTS.stallRpm || throttle > 0.25) return 0;
  const target = DRIVETRAIN_CONSTANTS.idleRpm;
  const err = target - rpm;
  if (err < -40) return 0;
  const baseIdle = engineFrictionTorque(target);
  const prop = err * 0.065;
  const throttleFade = 1 - smoothstep(throttle / 0.25);
  return Math.max(0, Math.min(21, baseIdle + prop)) * throttleFade;
}

/**
 * Attempt to shift into targetGear (-1..5).
 */
export function attemptGearShift(v, targetGear, mode = 'real_mt', clutchPedalOverride = 0) {
  const prevGear = v.gear;
  if (targetGear === prevGear) {
    return { shifted: false, grind: false, prevGear, newGear: prevGear };
  }

  const effectiveClutch = Math.max(v.clutch, clutchPedalOverride);
  const shiftingToNeutral = targetGear === 0;

  // Prevent slamming into Reverse while moving forward > 5 km/h
  if (targetGear === -1 && v.speed > 1.6) {
    v.gearGrindFlash = 0.65;
    v.shakeTimer = Math.max(v.shakeTimer, 0.24);
    return { shifted: false, grind: true, prevGear, newGear: prevGear };
  }

  if (mode === 'real_mt' && !shiftingToNeutral) {
    if (effectiveClutch < DRIVETRAIN_CONSTANTS.clutchShiftMinPedal) {
      v.gearGrindFlash = 0.65;
      v.shakeTimer = Math.max(v.shakeTimer, 0.24);
      return { shifted: false, grind: true, prevGear, newGear: prevGear };
    }
  }

  if (prevGear >= 1) v.lastForwardGear = prevGear;
  if (targetGear >= 1) {
    const refGear = prevGear >= 1 ? prevGear : (v.lastForwardGear || 0);
    if (refGear >= 1 && targetGear > refGear) v.lastShiftDir = 1; // Upshift
    else if (refGear >= 1 && targetGear < refGear) v.lastShiftDir = -1; // Downshift
    else v.lastShiftDir = 0;
    v.lastForwardGear = targetGear;
  }

  v.gear = targetGear;
  return { shifted: true, grind: false, prevGear, newGear: targetGear };
}

/**
 * 240Hz sub-stepped real MT drivetrain + Ackermann bicycle dynamics integrator.
 */
export function stepVehiclePhysics(v, inputs, dt) {
  const events = {
    stalledNow: false,
    fuelDepletedNow: false,
    oilDepletedNow: false,
    oilDryDamage: 0,
    hydrolockedNow: false,
    mudRockProgress: false,
    revMatchEvent: 'none',
    overRevDamage: 0,
    handbrakeBiteDetected: false,
  };

  if (dt <= 0) return events;

  const {
    finalDrive,
    tireRadius,
    vehicleMass,
    wheelbase,
    maxSteerAngle,
    flywheelInertia,
    stallRpm,
    revLimiterRpm,
    overRevRpm,
    clutchPeakTorque,
    drivetrainEfficiency,
  } = DRIVETRAIN_CONSTANTS;

  const fx = inputs.faultEffects || {};
  const steerDrift = fx.steerDrift || 0;
  const rollDragAdd = fx.rollDragAdd || 0;
  const oilDrainMult = fx.oilDrainMult || 1.0;
  const clutchTorqueMult = fx.clutchTorqueMult || 1.0;
  const brakeMult = fx.brakeMult || 1.0;

  v.throttle = Math.max(0, Math.min(1, inputs.throttle));
  v.brake = Math.max(0, Math.min(1, inputs.brake));
  v.clutch = Math.max(0, Math.min(1, inputs.clutchPedal));
  v.handbrake = Boolean(inputs.handbrake);
  v.steer = Math.max(-1, Math.min(1, inputs.steer));

  if (v.gearGrindFlash > 0) v.gearGrindFlash = Math.max(0, v.gearGrindFlash - dt);
  if (v.shakeTimer > 0) v.shakeTimer = Math.max(0, v.shakeTimer - dt);
  if (v.revMatchTimer > 0) {
    v.revMatchTimer = Math.max(0, v.revMatchTimer - dt);
    if (v.revMatchTimer <= 0) v.revMatchQuality = 'none';
  }

  const prevCoupling = v.clutchCoupling;
  const coupling = computeClutchClamping(v.clutch);
  v.clutchCoupling = coupling;

  const gearRatio = GEAR_RATIOS[v.gear] ?? 0;
  const totalRatio = gearRatio * finalDrive; // signed: negative for Reverse

  const surface = inputs.surface ?? 'asphalt';
  const is4WD = inputs.fourWheelDrive ?? Boolean(v.fourWheelDrive);
  v.fourWheelDrive = is4WD;
  v.surface = surface;

  // Water wading & engine air-intake hydrolock (MudRunner-style flooded crossing)
  const waterDepth = Math.max(0, Number(inputs.waterDepth) || 0);
  const hasSnorkel = Boolean(inputs.hasSnorkel);
  const safeIntakeDepth = hasSnorkel ? 0.95 : 0.50;
  v.waterDepth = waterDepth;
  if (waterDepth > safeIntakeDepth && v.engineOn) {
    const excess = waterDepth - safeIntakeDepth;
    const bowWaveFactor = 1.0 + Math.abs(v.speed) * 0.28;
    v.waterIntakeLevel = Math.min(1.0, (v.waterIntakeLevel || 0) + excess * 1.45 * bowWaveFactor * dt);
    if (v.waterIntakeLevel >= 1.0) {
      v.engineOn = false;
      v.stalled = true;
      v.rpm = 0;
      v.hull = Math.max(1, v.hull - 14);
      v.shakeTimer = 0.55;
      v.waterIntakeLevel = 0.6;
      events.hydrolockedNow = true;
    }
  } else {
    v.waterIntakeLevel = Math.max(0, (v.waterIntakeLevel || 0) - 0.55 * dt);
  }

  // Fuel & Engine Oil consumption (4WD adds realistic +16% fuel burn; oil leak fault burns oil 2.35x faster!)
  if (v.oil === undefined) v.oil = 100;
  if (v.engineOn && inputs.consumeFuel) {
    const rpmFactor = 0.22 + (v.rpm / 6500) * 0.45 + v.throttle * 0.48;
    const wdMult = is4WD ? 1.16 : 1.0;
    const diffFuelMult = inputs.fuelMult ?? 1.0;
    v.fuel = Math.max(0, v.fuel - rpmFactor * 0.52 * wdMult * diffFuelMult * dt);
    if (v.fuel <= 0) {
      v.engineOn = false;
      events.fuelDepletedNow = true;
    }

    const prevOil = v.oil;
    const oilRate = (0.16 + (v.rpm / 6500) * 0.24) * oilDrainMult * diffFuelMult;
    v.oil = Math.max(0, v.oil - oilRate * dt);
    if (prevOil > 0 && v.oil <= 0) {
      events.oilDepletedNow = true;
    }
    if (v.oil <= 0 && v.rpm > 1200) {
      events.oilDryDamage = 2.6 * dt;
      v.shakeTimer = Math.max(v.shakeTimer, 0.12);
    }
  }
  const oilPowerMult = v.oil <= 0 ? 0.56 : v.oil < 15 ? 0.84 : 1.0;

  const isRain = inputs.weather === 'rain';
  const isMud = surface === 'mud';
  const isSand = surface === 'sand';
  const isGrass = surface === 'grass';
  const mudSink = v.mudSink || 0;
  const surfaceGrip = isMud
    ? Math.max(0.28, 0.46 - mudSink * 0.14)
    : waterDepth >= 0.25
      ? 0.52
      : surface === 'puddle'
        ? 0.56
        : isSand
          ? (is4WD ? 0.78 : 0.60)
          : isGrass
            ? (is4WD ? 0.84 : 0.74)
            : surface === 'dirt'
              ? 0.72
              : 1.0;
  const tireGrip = (isRain && !isMud ? 0.64 : isRain && isMud ? 0.88 : 1.0) * surfaceGrip;
  const drivenWeightShare = is4WD ? 0.84 : 0.56;
  const surfaceRollDrag =
    (isMud
      ? 440 + mudSink * 1020
      : isSand
        ? (is4WD ? 215 : 430)
        : isGrass
          ? 225
          : surface === 'dirt'
            ? 295
            : waterDepth >= 0.25
              ? 240 + waterDepth * 260
              : 145) + rollDragAdd;
  const puddleSplashDrag = (surface === 'puddle' ? 16.0 : 0) + (isMud ? 22.0 + mudSink * 28.0 : 0) + waterDepth * 44.0;
  const wheelspinTractionRetention = isMud ? 0.56 : isSand ? 0.72 : 0.84;

  const substeps = Math.max(4, Math.ceil(dt * 240));
  const subDt = dt / substeps;

  let omegaE = v.rpm * RPM_TO_RAD;
  let speed = v.speed;
  let wheelspinFlag = false;
  let accumEngineBrake = 0;
  let accumBiteLoad = 0;
  let accumAccel = 0;
  let clutchHeatRate = 0;

  // Detect fresh clutch engagement while rolling for Rev-Match feedback
  const justEngaged =
    prevCoupling < 0.35 && coupling >= 0.35 && v.gear !== 0 && Math.abs(speed) > 2.2;
  let revMatchChecked = false;

  for (let s = 0; s < substeps; s++) {
    const wheelOmega = speed / tireRadius;
    const transInputOmega = v.gear === 0 ? omegaE : wheelOmega * totalRatio;

    // 1. Engine Torque
    let tEngine = 0;
    if (v.engineOn && v.fuel > 0) {
      const currentRpm = omegaE * RAD_TO_RPM;
      const revCut = currentRpm >= revLimiterRpm ? 0 : 1;
      const peak = enginePeakTorque(currentRpm, inputs.engineUpgrade || 0) * oilPowerMult;
      const tCombust = peak * v.throttle * revCut;
      const tIacv = idleControlTorque(currentRpm, v.throttle);
      const tFric = engineFrictionTorque(currentRpm) * (1 - 0.72 * v.throttle);
      tEngine = tCombust + tIacv - tFric;
    } else {
      tEngine = -engineFrictionTorque(Math.max(0, omegaE * RAD_TO_RPM)) * 1.45;
    }

    // 2. Dry Single-Plate Friction Clutch (reduced capacity if slipping_clutch fault is active!)
    let tClutch = 0;
    const tClutchMax = coupling * clutchPeakTorque * clutchTorqueMult;

    if (v.gear !== 0 && tClutchMax > 0.01) {
      const deltaOmega = omegaE - transInputOmega;
      const kSlip = 3.2;
      tClutch = Math.max(-tClutchMax, Math.min(tClutchMax, deltaOmega * kSlip));

      if (justEngaged && !revMatchChecked) {
        revMatchChecked = true;
        const isUpshift = v.lastShiftDir === 1;
        v.lastShiftDir = 0;
        const slipRpm = Math.abs(deltaOmega * RAD_TO_RPM);
        const projectedRpm = transInputOmega * RAD_TO_RPM;
        if (projectedRpm > overRevRpm) {
          v.revMatchQuality = 'overrev';
          v.revMatchTimer = 2.6;
          events.revMatchEvent = 'overrev';
          v.shakeTimer = Math.max(v.shakeTimer, 0.35);
          events.overRevDamage += 6;
        } else if (!isUpshift && slipRpm < 450 && Math.abs(speed) > 4.2) {
          v.revMatchQuality = 'perfect';
          v.revMatchTimer = 2.4;
          events.revMatchEvent = 'perfect';
        } else if (!isUpshift && slipRpm > 1800 && deltaOmega < 0) {
          v.revMatchQuality = 'rough';
          v.revMatchTimer = 2.4;
          events.revMatchEvent = 'rough';
          v.shakeTimer = Math.max(v.shakeTimer, 0.18);
        }
      }

      const slipPower = Math.abs(tClutch * deltaOmega);
      if (slipPower > 1800) {
        clutchHeatRate += (slipPower - 1800) / 38000;
      }

      if (tClutch < -4 && v.throttle < 0.08) {
        accumEngineBrake += Math.min(1, Math.abs(tClutch) / 28);
      }
    }

    // 3. Engine Flywheel Integration
    const alphaE = (tEngine - tClutch) / flywheelInertia;
    omegaE += alphaE * subDt;
    if (omegaE < 0) omegaE = 0;

    const rpmAfter = omegaE * RAD_TO_RPM;
    if (
      v.engineOn &&
      !inputs.ignitionGraceActive &&
      rpmAfter < stallRpm &&
      inputs.transmissionMode === 'real_mt'
    ) {
      v.engineOn = false;
      v.stalled = true;
      omegaE = 0;
      v.shakeTimer = 0.38;
      events.stalledNow = true;
    } else if (v.engineOn && inputs.transmissionMode === 'assist_seq' && rpmAfter < 720) {
      omegaE = 720 * RPM_TO_RAD;
    }

    if (rpmAfter > overRevRpm) {
      events.overRevDamage += 10 * subDt;
      omegaE = Math.min(omegaE, 8300 * RPM_TO_RAD);
    }

    // 4. Longitudinal Vehicle Forces
    let fDrive = 0;
    if (v.gear !== 0) {
      fDrive = (tClutch * totalRatio * drivetrainEfficiency) / tireRadius;

      const maxTractionForce = vehicleMass * 9.81 * drivenWeightShare * tireGrip;
      if (Math.abs(fDrive) > maxTractionForce && !v.handbrake && v.brake < 0.2) {
        wheelspinFlag = true;
        fDrive = Math.sign(fDrive) * maxTractionForce * wheelspinTractionRetention;
      }
    }

    const fGravity = -vehicleMass * 9.81 * Math.sin(inputs.slopeRad || 0);
    const fAero = -(0.58 + puddleSplashDrag) * speed * Math.abs(speed);
    const fRoll = Math.abs(speed) > 0.02 ? -Math.sign(speed) * surfaceRollDrag : 0;

    const maxFootBrakeForce = vehicleMass * (isRain ? 7.8 : 11.8) * v.brake * brakeMult;
    const maxHandbrakeForce = v.handbrake ? vehicleMass * 7.6 : 0;
    const totalBrakeCapacity = maxFootBrakeForce + maxHandbrakeForce;

    // Half-clutch bite load felt against handbrake / footbrake (hill-start tactile cue!)
    if ((v.handbrake || v.brake > 0.2) && Math.abs(speed) < 0.25 && Math.abs(fDrive) > 250) {
      const loadRatio = Math.min(1, Math.abs(fDrive) / 3600);
      accumBiteLoad += loadRatio;
      if (v.handbrake && loadRatio > 0.32 && v.gear === 1) {
        events.handbrakeBiteDetected = true;
      }
    }

    const fNetNoBrake = fDrive + fGravity + fAero + fRoll;

    if (totalBrakeCapacity > 1) {
      if (Math.abs(speed) < 0.06) {
        if (Math.abs(fNetNoBrake) <= totalBrakeCapacity) {
          speed = 0;
        } else {
          const residual = fNetNoBrake - Math.sign(fNetNoBrake) * totalBrakeCapacity;
          const a = residual / vehicleMass;
          speed += a * subDt;
          accumAccel += a;
        }
      } else {
        const fBrake = -Math.sign(speed) * totalBrakeCapacity;
        const a = (fNetNoBrake + fBrake) / vehicleMass;
        const nextSpeed = speed + a * subDt;
        if (Math.sign(nextSpeed) !== Math.sign(speed) && Math.abs(fNetNoBrake) <= totalBrakeCapacity) {
          speed = 0;
        } else {
          speed = nextSpeed;
        }
        accumAccel += a;
      }
    } else {
      const a = fNetNoBrake / vehicleMass;
      const nextSpeed = speed + a * subDt;
      if (Math.abs(fDrive) < 20 && Math.abs(fGravity) < 80 && Math.abs(nextSpeed) < 0.03) {
        speed = 0;
      } else {
        speed = nextSpeed;
      }
      accumAccel += a;
    }
  }

  v.rpm = omegaE * RAD_TO_RPM;
  v.speed = speed;
  v.transInputRpm =
    v.gear === 0 ? v.rpm : Math.abs((speed / tireRadius) * totalRatio * RAD_TO_RPM);
  v.clutchSlipRpm = v.gear === 0 ? 0 : Math.abs(v.rpm - v.transInputRpm);
  v.wheelspin = wheelspinFlag;
  v.engineBraking = Math.min(1, accumEngineBrake / substeps);
  v.biteLoad = Math.min(1, accumBiteLoad / substeps);
  v.lugShudder =
    v.engineOn && v.gear !== 0 && coupling > 0.3 && v.rpm < 800 && v.rpm > stallRpm
      ? smoothstep((800 - v.rpm) / (800 - stallRpm))
      : 0;
  v.clutchTemp = Math.max(0, Math.min(1, v.clutchTemp + (clutchHeatRate / substeps) * dt - 0.09 * dt));

  // MudRunner deep-mud sinking, gentle 4WD crawl recovery, and 1st <-> R rocking compaction
  if (isMud) {
    if (wheelspinFlag) {
      // Spinning tires aggressively digs deeper ruts (worse in 2WD)
      const digRate = is4WD ? 0.24 : 0.42;
      v.mudSink = Math.min(1.0, (v.mudSink || 0) + digRate * dt);
    } else if (Math.abs(v.speed) > 0.35) {
      // Smooth non-spinning traction gradually climbs onto firmer ruts
      const climbRate = is4WD ? 0.32 : 0.16;
      v.mudSink = Math.max(0.08, (v.mudSink || 0) - climbRate * dt);
    } else {
      // Standing in deep mud gently settles to shallow rut baseline
      v.mudSink = Math.max(v.mudSink || 0, Math.min(0.18, (v.mudSink || 0) + 0.08 * dt));
    }

    // Rocking technique: reversing direction while bogged compacts rut walls to reduce sink
    const moveDir = v.speed > 0.18 ? 1 : v.speed < -0.18 ? -1 : 0;
    if (moveDir !== 0) {
      if (v.lastMudMoveDir && v.lastMudMoveDir !== moveDir && (v.mudSink || 0) > 0.22) {
        v.mudSink = Math.max(0.1, v.mudSink - 0.19);
        events.mudRockProgress = true;
      }
      v.lastMudMoveDir = moveDir;
    }
  } else {
    v.mudSink = Math.max(0, (v.mudSink || 0) - 0.85 * dt);
    if (v.mudSink < 0.05) v.lastMudMoveDir = 0;
  }

  // 5. Ackermann Bicycle Steering (Unconstrained 360 deg + junker bent-shaft/puncture pull drift!)
  const speedRatio = Math.min(1, Math.abs(v.speed) / 26);
  const maxAngleAtSpeed = maxSteerAngle * (1 - 0.58 * speedRatio);
  const driftBias = Math.abs(v.speed) > 0.5 ? steerDrift * Math.min(1, Math.abs(v.speed) / 5.0) : 0;
  const effectiveSteer = Math.max(-1.12, Math.min(1.12, v.steer + driftBias));
  const targetSteerAngle = effectiveSteer * maxAngleAtSpeed;
  v.steerAngle += (targetSteerAngle - v.steerAngle) * Math.min(1, dt * 11);

  const mudSteerDrag = isMud ? Math.max(0.55, 1.0 - (v.mudSink || 0) * 0.42) : 1.0;
  const yawRate = (v.speed / wheelbase) * Math.tan(v.steerAngle) * (isRain ? 0.86 : 1.0) * mudSteerDrag;
  v.heading += yawRate * dt;

  if ((isRain || isMud || isSand) && Math.abs(v.speed) > (isMud ? 1.5 : 6)) {
    v.lateralVel += -Math.sin(v.steerAngle) * Math.abs(v.speed) * (isSand ? 0.09 : 0.14) * dt;
    if (wheelspinFlag) {
      v.lateralVel += (Math.sin(v.odometer * 3.1) * (isMud ? 0.75 : 0.4) + v.steer * 0.7) * dt;
    }
  }
  v.lateralVel *= Math.exp(-(isRain || isMud ? 2.6 : isSand ? 5.2 : 9.0) * dt);

  const dx = (-Math.sin(v.heading) * v.speed + Math.cos(v.heading) * v.lateralVel) * dt;
  const dz = (-Math.cos(v.heading) * v.speed - Math.sin(v.heading) * v.lateralVel) * dt;
  v.x += dx;
  v.z += dz;
  v.odometer += Math.hypot(dx, dz);

  // 6. Dynamic Suspension Squat/Dive & Cornering/Mud-Rut Body Roll
  const avgAccel = accumAccel / substeps;
  const targetSquat =
    Math.max(-0.055, Math.min(0.055, avgAccel * 0.0055)) +
    v.biteLoad * (v.gear === -1 ? -0.022 : 0.028);
  v.suspensionSquat += (targetSquat - v.suspensionSquat) * Math.min(1, dt * 10);

  const mudRutRoll = (v.mudSink || 0) * Math.sin(v.odometer * 1.15 + 0.6) * 0.072;
  const targetRoll = Math.max(-0.11, Math.min(0.11, -yawRate * Math.abs(v.speed) * 0.0045 + mudRutRoll));
  v.roll += (targetRoll - v.roll) * Math.min(1, dt * 9);

  return events;
}

export function createInitialVehicleState() {
  return {
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    pitch: 0,
    terrainPitch: 0,
    roll: 0,
    suspensionSquat: 0,
    speed: 0,
    lateralVel: 0,
    rpm: 0,
    transInputRpm: 0,
    gear: 0,
    engineOn: false,
    stalled: false,
    clutch: 0,
    clutchCoupling: 1,
    clutchSlipRpm: 0,
    clutchTemp: 0,
    biteLoad: 0,
    throttle: 0,
    brake: 0,
    handbrake: true,
    steer: 0,
    steerAngle: 0,
    fourWheelDrive: false,
    surface: 'asphalt',
    waterDepth: 0,
    waterIntakeLevel: 0,
    mudSink: 0,
    lastMudMoveDir: 0,
    wheelspin: false,
    engineBraking: 0,
    lugShudder: 0,
    revMatchQuality: 'none',
    revMatchTimer: 0,
    lastForwardGear: 0,
    lastShiftDir: 0,
    gearGrindFlash: 0,
    shakeTimer: 0,
    fuel: 100,
    oil: 100,
    hull: 100,
    maxHull: 100,
    wiperPhase: 0,
    odometer: 0,
  };
}
