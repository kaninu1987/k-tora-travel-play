/**
 * Junker Kei Truck Mechanical Faults System (v6.0)
 *
 * New runs start with a genuinely beat-up old kei truck carrying 2–3 random mechanical faults
 * (bent drive shaft / alignment pull, slow tire puncture, oil pan leak, worn clutch, worn brakes).
 * Faults affect live 240Hz vehicle physics until repaired via Cargo Materials or the Merchant!
 */

export const FAULT_CATALOG = {
  bent_shaft: {
    id: 'bent_shaft',
    icon: '🔧',
    name: 'シャフト歪み',
    shortName: 'シャフト歪み',
    desc: 'ドライブシャフトと足回りが歪み、真っ直ぐ握ってもハンドルが片側へ流れ振動する',
    repairItem: 'engine_part',
    repairAlt: 'repair',
    merchantCost: 30,
  },
  slow_puncture: {
    id: 'slow_puncture',
    icon: '🛞',
    name: 'タイヤパンク気味',
    shortName: 'タイヤ異常',
    desc: '片輪の空気圧が抜けており、走行抵抗が増えて片側へハンドルが取られる',
    repairItem: 'repair',
    repairAlt: 'scrap',
    merchantCost: 25,
  },
  oil_leak: {
    id: 'oil_leak',
    icon: '🛢',
    name: 'オイルパン滲み漏れ',
    shortName: 'オイル漏れ',
    desc: 'エンジンオイルが走行中に通常の2.3倍の速さで減る（焼き付き注意！）',
    repairItem: 'engine_part',
    repairAlt: 'repair',
    merchantCost: 30,
  },
  slipping_clutch: {
    id: 'slipping_clutch',
    icon: '⚙',
    name: 'クラッチ板摩耗',
    shortName: 'クラッチ滑り',
    desc: 'クラッチの伝達力が低下し、急坂や強い加速で滑りやすくなる',
    repairItem: 'engine_part',
    repairAlt: 'scrap',
    merchantCost: 35,
  },
  worn_brakes: {
    id: 'worn_brakes',
    icon: '🛑',
    name: 'ブレーキパッド摩耗',
    shortName: 'ブレーキ劣化',
    desc: 'フットブレーキの制動力が約35%低下し、制動距離が伸びる',
    repairItem: 'scrap',
    repairAlt: 'repair',
    merchantCost: 25,
  },
};

/**
 * Rolls 2–3 authentic starter junker faults:
 *  - Always includes at least 1 steering/alignment fault (bent_shaft or slow_puncture) so the truck feels genuinely beaten-up!
 *  - Always includes 1–2 mechanical faults (oil_leak / slipping_clutch / worn_brakes).
 */
export function rollStarterFaults() {
  const steerPool = ['bent_shaft', 'slow_puncture'];
  const mechPool = ['oil_leak', 'slipping_clutch', 'worn_brakes'];
  const pickSteer = steerPool[Math.floor(Math.random() * steerPool.length)];
  const pullDir = Math.random() < 0.5 ? -1 : 1; // -1 = pulls right, +1 = pulls left (vehicle steer sign)

  // Shuffle mechanical pool and take 1 or 2 (50% chance for 2 total, 50% for 3 total)
  for (let i = mechPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [mechPool[i], mechPool[j]] = [mechPool[j], mechPool[i]];
  }
  const mechCount = Math.random() < 0.55 ? 2 : 1;
  const result = [{ id: pickSteer, dir: pullDir }];
  for (let i = 0; i < mechCount; i++) {
    result.push({ id: mechPool[i], dir: 0 });
  }
  return result;
}

/**
 * Computes aggregate live physics penalties from active truck faults.
 */
export function computeFaultEffects(faults = []) {
  let steerDrift = 0;
  let rollDragAdd = 0;
  let oilDrainMult = 1.0;
  let clutchTorqueMult = 1.0;
  let brakeMult = 1.0;
  let shudderAmp = 0;

  for (const f of faults) {
    const dir = f.dir || 1;
    if (f.id === 'bent_shaft') {
      steerDrift += dir * 0.145;
      shudderAmp += 0.011;
    } else if (f.id === 'slow_puncture') {
      steerDrift += dir * 0.11;
      rollDragAdd += 135;
      shudderAmp += 0.008;
    } else if (f.id === 'oil_leak') {
      oilDrainMult *= 2.35;
    } else if (f.id === 'slipping_clutch') {
      clutchTorqueMult *= 0.64;
    } else if (f.id === 'worn_brakes') {
      brakeMult *= 0.65;
    }
  }

  return {
    steerDrift: Math.max(-0.26, Math.min(0.26, steerDrift)),
    rollDragAdd,
    oilDrainMult,
    clutchTorqueMult,
    brakeMult,
    shudderAmp,
  };
}

export function formatFaultLabel(fault) {
  const def = FAULT_CATALOG[fault.id];
  if (!def) return fault.id;
  if (fault.id === 'bent_shaft' || fault.id === 'slow_puncture') {
    const side = (fault.dir || 1) > 0 ? '左流れ' : '右流れ';
    return `${def.icon} ${def.shortName}(${side})`;
  }
  return `${def.icon} ${def.shortName}`;
}
