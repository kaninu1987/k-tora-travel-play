import * as THREE from 'three';

/**
 * 4 Fixed Ammo Categories (v7.0) — Shared across all 8 firearms!
 */
export const AMMO_TYPES = Object.freeze({
  pistol: {
    id: 'pistol',
    itemKind: 'ammo_pistol',
    name: '拳銃 / SMG弾',
    shortName: '9mm/.357',
    icon: '🔫',
    color: '#fbbf24',
    packAmount: 24,
    shopPrice: 18,
  },
  shotgun: {
    id: 'shotgun',
    itemKind: 'ammo_shotgun',
    name: '12G 散弾シェル',
    shortName: '12G散弾',
    icon: '💥',
    color: '#f87171',
    packAmount: 12,
    shopPrice: 24,
  },
  rifle: {
    id: 'rifle',
    itemKind: 'ammo_rifle',
    name: '.308 ライフル弾',
    shortName: '.308弾',
    icon: '🎯',
    color: '#60a5fa',
    packAmount: 12,
    shopPrice: 28,
  },
  magnum: {
    id: 'magnum',
    itemKind: 'ammo_magnum',
    name: '.44 マグナム重弾',
    shortName: '.44重弾',
    icon: '⚡',
    color: '#facc15',
    packAmount: 8,
    shopPrice: 44,
  },
});

export const AMMO_ORDER = ['pistol', 'shotgun', 'rifle', 'magnum'];

/**
 * 4 Weapon Rarity Tiers — Scarcity & visual prestige
 */
export const WEAPON_RARITY = Object.freeze({
  common: {
    id: 'common',
    stars: '★',
    label: 'COMMON',
    jpLabel: '並品',
    color: '#cbd5e1',
    bg: 'rgba(100, 116, 139, 0.28)',
    border: '#94a3b8',
  },
  uncommon: {
    id: 'uncommon',
    stars: '★★',
    label: 'UNCOMMON',
    jpLabel: '良品',
    color: '#4ade80',
    bg: 'rgba(34, 197, 94, 0.22)',
    border: '#22c55e',
  },
  rare: {
    id: 'rare',
    stars: '★★★',
    label: 'RARE',
    jpLabel: '希少',
    color: '#38bdf8',
    bg: 'rgba(14, 165, 233, 0.24)',
    border: '#0ea5e9',
  },
  legendary: {
    id: 'legendary',
    stars: '★★★★',
    label: 'LEGENDARY',
    jpLabel: '伝説',
    color: '#facc15',
    bg: 'rgba(234, 179, 8, 0.26)',
    border: '#eab308',
  },
});

/**
 * Full 8-Weapon Roster balancing, feel, ammo type, reload mechanics, and rarity specs.
 */
export const WEAPON_SPECS = Object.freeze({
  revolver: {
    id: 'revolver',
    itemKind: 'wpn_revolver',
    name: 'サバイバル・リボルバー (.357)',
    shortName: 'リボルバー',
    icon: '🔫',
    ammoType: 'pistol',
    rarity: 'common',
    minDay: 1,
    shopPrice: 45,
    sellValue: 20,
    oneHanded: true,
    autoFire: false,
    reloadStyle: 'cylinder',
    armorPierce: 1.0,
    magSize: 6,
    pellets: 1,
    baseDmg: 42,
    modDmg: 58,
    hsMult: 1.65,
    fireCooldown: 0.34,
    reloadDuration: 1.85,
    boltDuration: 0,
    pumpDuration: 0,
    hipSpread: 0.017,
    adsSpread: 0.004,
    bloomPerShotHip: 0.036,
    bloomPerShotAds: 0.022,
    kickPitchHip: 0.068,
    kickPitchAds: 0.044,
    kickYawHip: 0.034,
    kickYawAds: 0.020,
    adsFov: 50,
    hipPos: [0.19, -0.175, -0.39],
    adsPos: [0.0, -0.086, -0.32],
    smokeCount: 4,
    casingKind: 'brass',
    range: 58,
  },
  pistol_9mm: {
    id: 'pistol_9mm',
    itemKind: 'wpn_pistol_9mm',
    name: '9mm 自動拳銃 (タクティカル)',
    shortName: '9mm自動拳銃',
    icon: '🔫',
    ammoType: 'pistol',
    rarity: 'common',
    minDay: 1,
    shopPrice: 68,
    sellValue: 32,
    oneHanded: true,
    autoFire: false,
    reloadStyle: 'mag',
    armorPierce: 1.0,
    magSize: 12,
    pellets: 1,
    baseDmg: 31,
    modDmg: 43,
    hsMult: 1.60,
    fireCooldown: 0.19,
    reloadDuration: 1.50,
    boltDuration: 0,
    pumpDuration: 0,
    hipSpread: 0.019,
    adsSpread: 0.0045,
    bloomPerShotHip: 0.030,
    bloomPerShotAds: 0.018,
    kickPitchHip: 0.048,
    kickPitchAds: 0.030,
    kickYawHip: 0.024,
    kickYawAds: 0.014,
    adsFov: 52,
    hipPos: [0.19, -0.175, -0.38],
    adsPos: [0.0, -0.082, -0.30],
    smokeCount: 3,
    casingKind: 'pistol',
    range: 54,
  },
  shotgun: {
    id: 'shotgun',
    itemKind: 'wpn_shotgun',
    name: '中折れ二連散弾銃 (12G)',
    shortName: '二連散弾銃',
    icon: '💥',
    ammoType: 'shotgun',
    rarity: 'uncommon',
    minDay: 1,
    shopPrice: 110,
    sellValue: 52,
    oneHanded: false,
    autoFire: false,
    reloadStyle: 'break',
    armorPierce: 1.0,
    magSize: 2,
    pellets: 6,
    baseDmg: 19,
    modDmg: 25,
    hsMult: 1.35,
    fireCooldown: 0.42,
    reloadDuration: 1.95,
    boltDuration: 0,
    pumpDuration: 0,
    hipSpread: 0.062,
    adsSpread: 0.038,
    bloomPerShotHip: 0.055,
    bloomPerShotAds: 0.042,
    kickPitchHip: 0.105,
    kickPitchAds: 0.082,
    kickYawHip: 0.048,
    kickYawAds: 0.032,
    adsFov: 56,
    hipPos: [0.17, -0.185, -0.35],
    adsPos: [0.0, -0.085, -0.28],
    smokeCount: 7,
    casingKind: 'shotgun',
    range: 30,
  },
  smg: {
    id: 'smg',
    itemKind: 'wpn_smg',
    name: '廃材サブマシンガン (9mm連射)',
    shortName: '廃材SMG',
    icon: '🔥',
    ammoType: 'pistol',
    rarity: 'uncommon',
    minDay: 2,
    shopPrice: 135,
    sellValue: 64,
    oneHanded: false,
    autoFire: true,
    reloadStyle: 'mag',
    armorPierce: 0.95,
    magSize: 24,
    pellets: 1,
    baseDmg: 21,
    modDmg: 29,
    hsMult: 1.45,
    fireCooldown: 0.105,
    reloadDuration: 1.75,
    boltDuration: 0,
    pumpDuration: 0,
    hipSpread: 0.032,
    adsSpread: 0.011,
    bloomPerShotHip: 0.022,
    bloomPerShotAds: 0.014,
    kickPitchHip: 0.032,
    kickPitchAds: 0.020,
    kickYawHip: 0.028,
    kickYawAds: 0.016,
    adsFov: 52,
    hipPos: [0.18, -0.18, -0.36],
    adsPos: [0.0, -0.088, -0.28],
    smokeCount: 2,
    casingKind: 'pistol',
    range: 46,
  },
  rifle: {
    id: 'rifle',
    itemKind: 'wpn_rifle',
    name: 'ボルトアクション猟銃 (.308)',
    shortName: 'ボルト猟銃',
    icon: '🎯',
    ammoType: 'rifle',
    rarity: 'rare',
    minDay: 2,
    shopPrice: 185,
    sellValue: 88,
    oneHanded: false,
    autoFire: false,
    reloadStyle: 'bolt',
    armorPierce: 1.15,
    magSize: 5,
    pellets: 1,
    baseDmg: 72,
    modDmg: 98,
    hsMult: 2.0,
    fireCooldown: 0.25,
    reloadDuration: 2.15,
    boltDuration: 0.72,
    pumpDuration: 0,
    hipSpread: 0.026,
    adsSpread: 0.0012,
    bloomPerShotHip: 0.040,
    bloomPerShotAds: 0.014,
    kickPitchHip: 0.082,
    kickPitchAds: 0.056,
    kickYawHip: 0.026,
    kickYawAds: 0.012,
    adsFov: 34,
    hipPos: [0.18, -0.18, -0.34],
    adsPos: [0.0, -0.092, -0.25],
    smokeCount: 5,
    casingKind: 'rifle',
    range: 82,
  },
  pump_shotgun: {
    id: 'pump_shotgun',
    itemKind: 'wpn_pump_shotgun',
    name: 'タクティカル・ポンプ散弾銃 (12G)',
    shortName: 'ポンプ散弾銃',
    icon: '💥',
    ammoType: 'shotgun',
    rarity: 'rare',
    minDay: 3,
    shopPrice: 205,
    sellValue: 96,
    oneHanded: false,
    autoFire: false,
    reloadStyle: 'pump',
    armorPierce: 1.05,
    magSize: 6,
    pellets: 7,
    baseDmg: 20,
    modDmg: 27,
    hsMult: 1.40,
    fireCooldown: 0.26,
    reloadDuration: 2.15,
    boltDuration: 0,
    pumpDuration: 0.44,
    hipSpread: 0.052,
    adsSpread: 0.029,
    bloomPerShotHip: 0.048,
    bloomPerShotAds: 0.035,
    kickPitchHip: 0.098,
    kickPitchAds: 0.074,
    kickYawHip: 0.042,
    kickYawAds: 0.028,
    adsFov: 54,
    hipPos: [0.175, -0.185, -0.35],
    adsPos: [0.0, -0.088, -0.27],
    smokeCount: 7,
    casingKind: 'shotgun',
    range: 34,
  },
  battle_rifle: {
    id: 'battle_rifle',
    itemKind: 'wpn_battle_rifle',
    name: '軍用バトルライフル (.308 光学照準)',
    shortName: '軍用バトルライフル',
    icon: '👑',
    ammoType: 'rifle',
    rarity: 'legendary',
    minDay: 4,
    shopPrice: 295,
    sellValue: 145,
    oneHanded: false,
    autoFire: false,
    reloadStyle: 'mag',
    armorPierce: 1.30,
    magSize: 10,
    pellets: 1,
    baseDmg: 78,
    modDmg: 108,
    hsMult: 2.05,
    fireCooldown: 0.23,
    reloadDuration: 1.90,
    boltDuration: 0,
    pumpDuration: 0,
    hipSpread: 0.020,
    adsSpread: 0.0016,
    bloomPerShotHip: 0.032,
    bloomPerShotAds: 0.015,
    kickPitchHip: 0.068,
    kickPitchAds: 0.042,
    kickYawHip: 0.024,
    kickYawAds: 0.012,
    adsFov: 38,
    hipPos: [0.18, -0.185, -0.34],
    adsPos: [0.0, -0.104, -0.26],
    smokeCount: 5,
    casingKind: 'rifle',
    range: 86,
  },
  magnum_44: {
    id: 'magnum_44',
    itemKind: 'wpn_magnum_44',
    name: '終末ヘビーマグナム (.44 彫刻銃身)',
    shortName: '.44ヘビーマグナム',
    icon: '⚡',
    ammoType: 'magnum',
    rarity: 'legendary',
    minDay: 4,
    shopPrice: 315,
    sellValue: 155,
    oneHanded: true,
    autoFire: false,
    reloadStyle: 'cylinder',
    armorPierce: 1.45,
    magSize: 6,
    pellets: 1,
    baseDmg: 122,
    modDmg: 165,
    hsMult: 2.15,
    fireCooldown: 0.48,
    reloadDuration: 2.05,
    boltDuration: 0,
    pumpDuration: 0,
    hipSpread: 0.016,
    adsSpread: 0.0025,
    bloomPerShotHip: 0.048,
    bloomPerShotAds: 0.028,
    kickPitchHip: 0.118,
    kickPitchAds: 0.086,
    kickYawHip: 0.046,
    kickYawAds: 0.028,
    adsFov: 46,
    hipPos: [0.19, -0.175, -0.38],
    adsPos: [0.0, -0.092, -0.30],
    smokeCount: 7,
    casingKind: 'magnum',
    range: 70,
  },
});

export const WEAPON_ORDER = [
  'revolver',
  'pistol_9mm',
  'shotgun',
  'smg',
  'rifle',
  'pump_shotgun',
  'battle_rifle',
  'magnum_44',
];

export function getWeaponRarityMeta(weaponId) {
  const spec = WEAPON_SPECS[weaponId];
  return WEAPON_RARITY[spec?.rarity || 'common'] || WEAPON_RARITY.common;
}

/**
 * Day- & Building-Size-Gated Scarce Weapon Loot Roller!
 * Legendary weapons CANNOT drop early and only have a rare chance in deep Day 4-5+ ruins!
 */
export function rollBuildingWeaponLoot(day = 1, buildingSize = 'small') {
  const r = Math.random();
  if (day <= 1) {
    // Day 1: small chance of Common 9mm or Uncommon Double-Barrel in back room
    if (r < 0.35) return 'wpn_pistol_9mm';
    if (r < 0.58) return 'wpn_shotgun';
    return null;
  }
  if (day === 2) {
    if (r < 0.28) return 'wpn_shotgun';
    if (r < 0.54) return 'wpn_smg';
    if (r < 0.72) return 'wpn_pistol_9mm';
    return null;
  }
  if (day === 3) {
    if (buildingSize !== 'small' && r < 0.30) return 'wpn_rifle';
    if (buildingSize !== 'small' && r < 0.52) return 'wpn_pump_shotgun';
    if (r < 0.76) return Math.random() < 0.5 ? 'wpn_smg' : 'wpn_shotgun';
    return null;
  }
  if (day === 4) {
    // Day 4: Small chance (12%) of Legendary inside medium/large ruins!
    if (buildingSize === 'large' && r < 0.14) {
      return Math.random() < 0.5 ? 'wpn_battle_rifle' : 'wpn_magnum_44';
    }
    if (r < 0.45) return Math.random() < 0.5 ? 'wpn_pump_shotgun' : 'wpn_rifle';
    if (r < 0.75) return Math.random() < 0.5 ? 'wpn_smg' : 'wpn_shotgun';
    return null;
  }
  // Day 5+ / Endless: Deep large ruins can yield Rare or ~22% Legendary!
  if (buildingSize === 'large' && r < 0.24) {
    return Math.random() < 0.5 ? 'wpn_battle_rifle' : 'wpn_magnum_44';
  }
  if (buildingSize === 'medium' && r < 0.10) {
    return Math.random() < 0.5 ? 'wpn_battle_rifle' : 'wpn_magnum_44';
  }
  if (r < 0.62) return Math.random() < 0.5 ? 'wpn_pump_shotgun' : 'wpn_rifle';
  return 'wpn_smg';
}

/**
 * Generates randomized Day-gated Merchant firearm stock (2 guns per visit, Legendaries scarce!).
 */
export function rollMerchantWeaponStock(day = 1) {
  const stock = [];
  if (day <= 1) {
    stock.push('pistol_9mm', 'shotgun');
  } else if (day === 2) {
    stock.push(Math.random() < 0.5 ? 'shotgun' : 'pistol_9mm', 'smg');
  } else if (day === 3) {
    stock.push(Math.random() < 0.5 ? 'smg' : 'shotgun', Math.random() < 0.5 ? 'rifle' : 'pump_shotgun');
  } else if (day === 4) {
    stock.push(Math.random() < 0.5 ? 'rifle' : 'pump_shotgun');
    if (Math.random() < 0.35) {
      stock.push(Math.random() < 0.5 ? 'battle_rifle' : 'magnum_44');
    } else {
      stock.push('smg');
    }
  } else {
    stock.push(Math.random() < 0.5 ? 'pump_shotgun' : 'rifle');
    if (Math.random() < 0.55) {
      stock.push(Math.random() < 0.5 ? 'battle_rifle' : 'magnum_44');
    } else {
      stock.push(stock[0] === 'rifle' ? 'pump_shotgun' : 'rifle');
    }
  }
  return [...new Set(stock)];
}

/**
 * Picks an appropriate ammo crate kind weighted toward the day & current weapon!
 */
export function pickAmmoLootKind(day = 1, activeWeaponId = 'revolver') {
  const activeAmmo = WEAPON_SPECS[activeWeaponId]?.ammoType || 'pistol';
  const r = Math.random();
  // 42% chance to match player's currently equipped weapon's ammo (unless magnum early)
  if (r < 0.42 && (activeAmmo !== 'magnum' || day >= 4)) {
    return AMMO_TYPES[activeAmmo].itemKind;
  }
  if (day >= 4 && r > 0.86) return 'ammo_magnum';
  if (day >= 2 && r > 0.64) return 'ammo_rifle';
  if (r > 0.40) return 'ammo_shotgun';
  return 'ammo_pistol';
}

// =========================================================================
// Shared PBR Weapon Materials
// =========================================================================
function createMaterials() {
  return {
    steel: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.30, metalness: 0.74 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.40, metalness: 0.68 }),
    mattePolymer: new THREE.MeshStandardMaterial({ color: '#22262b', roughness: 0.74, metalness: 0.14 }),
    oliveAlloy: new THREE.MeshStandardMaterial({ color: '#3d4739', roughness: 0.50, metalness: 0.48 }),
    rustMetal: new THREE.MeshStandardMaterial({ color: '#5c4638', roughness: 0.64, metalness: 0.55 }),
    brightSteel: new THREE.MeshStandardMaterial({ color: '#d5dde6', roughness: 0.20, metalness: 0.90 }),
    goldAccent: new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.22, metalness: 0.92 }),
    wood: new THREE.MeshStandardMaterial({ color: '#704221', roughness: 0.70, metalness: 0.05 }),
    darkWood: new THREE.MeshStandardMaterial({ color: '#4d2b14', roughness: 0.76, metalness: 0.04 }),
    rosewood: new THREE.MeshStandardMaterial({ color: '#5c1f1c', roughness: 0.52, metalness: 0.08 }),
    brass: new THREE.MeshStandardMaterial({ color: '#e5b94c', roughness: 0.25, metalness: 0.92 }),
    spentBrass: new THREE.MeshStandardMaterial({ color: '#5c4b2a', roughness: 0.58, metalness: 0.65 }),
    redShell: new THREE.MeshStandardMaterial({ color: '#c82333', roughness: 0.42, metalness: 0.12 }),
    tritium: new THREE.MeshBasicMaterial({ color: '#4ade80' }),
    redDot: new THREE.MeshBasicMaterial({ color: '#f43f5e' }),
    orangeSight: new THREE.MeshBasicMaterial({ color: '#fb923c' }),
    opticGlass: new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.16, side: THREE.DoubleSide }),
    bore: new THREE.MeshBasicMaterial({ color: '#05070a' }),
  };
}

function attachMuzzleRig(parent, x, y, z, scale = 1.0) {
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(x, y, z);
  parent.add(muzzlePoint);

  const flashMat = new THREE.MeshBasicMaterial({
    color: '#ffe484',
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.065 * scale, 0), flashMat);
  muzzleFlash.scale.set(1.0, 1.0, 2.2);
  muzzleFlash.position.set(x, y, z - 0.04 * scale);
  parent.add(muzzleFlash);

  const muzzleLight = new THREE.PointLight('#ffbe55', 0, 6.5);
  muzzleLight.position.set(x, y, z);
  parent.add(muzzleLight);

  return { muzzlePoint, muzzleFlash, muzzleLight };
}

// =========================================================================
// 1. .357 REVOLVER (Common) & 8. .44 HEAVY MAGNUM (Legendary Gold/Chrome)
// =========================================================================
function buildRevolverModel(m, isMagnum = false) {
  const root = new THREE.Group();
  const bodyMat = isMagnum ? m.brightSteel : m.steel;
  const trimMat = isMagnum ? m.goldAccent : m.darkSteel;
  const gripMat = isMagnum ? m.rosewood : m.wood;
  const barrelLen = isMagnum ? 0.315 : 0.255;
  const barrelZ = isMagnum ? -0.24 : -0.21;

  const frameLower = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.072, 0.138), bodyMat);
  frameLower.position.set(0, 0.008, -0.02);
  const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.016, 0.132), bodyMat);
  topStrap.position.set(0, 0.070, -0.025);
  root.add(frameLower, topStrap);

  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(isMagnum ? 0.0185 : 0.0155, isMagnum ? 0.0195 : 0.0165, barrelLen, 8),
    bodyMat
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.052, barrelZ);
  const barrelRib = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, barrelLen - 0.01), trimMat);
  barrelRib.position.set(0, 0.070, barrelZ + 0.004);
  const underlug = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, barrelLen - 0.025), bodyMat);
  underlug.position.set(0, 0.030, barrelZ + 0.01);

  if (isMagnum) {
    // Vented rib slots + heavy muzzle brake ports
    for (let i = 0; i < 4; i++) {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.007, 0.026), m.bore);
      vent.position.set(0, 0.068, -0.14 - i * 0.055);
      root.add(vent);
    }
    const comp = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.044, 0.042), trimMat);
    comp.position.set(0, 0.052, -0.382);
    root.add(comp);
  }

  const tipZ = barrelZ - barrelLen * 0.5;
  const bore = new THREE.Mesh(new THREE.CircleGeometry(isMagnum ? 0.0105 : 0.0085, 10), m.bore);
  bore.position.set(0, 0.052, tipZ - 0.002);
  bore.rotation.y = Math.PI;
  root.add(barrel, barrelRib, underlug, bore);

  const sightY = isMagnum ? 0.088 : 0.081;
  const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.014, 0.016), trimMat);
  rearL.position.set(-0.009, sightY, 0.032);
  const rearR = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.014, 0.016), trimMat);
  rearR.position.set(0.009, sightY, 0.032);
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.018, 0.020), trimMat);
  frontPost.position.set(0, sightY, tipZ + 0.018);
  const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.0046, 0.0046, 0.005), isMagnum ? m.redDot : m.tritium);
  frontDot.position.set(0, sightY + 0.005, tipZ + 0.026);
  root.add(rearL, rearR, frontPost, frontDot);

  // Swing-out 6-shot cylinder
  const cylinderPivot = new THREE.Group();
  cylinderPivot.position.set(-0.024, 0.016, -0.028);
  const cylinderMesh = new THREE.Group();
  cylinderMesh.position.set(0.024, 0.022, 0);
  const cylR = isMagnum ? 0.031 : 0.027;
  const cylBody = new THREE.Mesh(new THREE.CylinderGeometry(cylR, cylR, 0.072, 12), trimMat);
  cylBody.rotation.x = Math.PI / 2;
  cylinderMesh.add(cylBody);

  const chamberRounds = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const roundMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(isMagnum ? 0.0072 : 0.0062, isMagnum ? 0.0072 : 0.0062, 0.076, 8),
      m.brass.clone()
    );
    roundMesh.rotation.x = Math.PI / 2;
    roundMesh.position.set(Math.sin(ang) * (cylR * 0.58), Math.cos(ang) * (cylR * 0.58), 0.003);
    cylinderMesh.add(roundMesh);
    chamberRounds.push(roundMesh);
  }
  const ejectorRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.10, 8), m.brightSteel);
  ejectorRod.rotation.x = Math.PI / 2;
  ejectorRod.position.set(0, 0, -0.070);
  cylinderMesh.add(ejectorRod);
  cylinderPivot.add(cylinderMesh);
  root.add(cylinderPivot);

  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0, 0.046, 0.044);
  const hammerSpur = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.026, 0.022), trimMat);
  hammerSpur.position.set(0, 0.012, 0.008);
  hammerSpur.rotation.x = -0.35;
  hammerPivot.add(hammerSpur);
  root.add(hammerPivot);

  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 12, Math.PI * 1.15), trimMat);
  guard.position.set(0, -0.025, -0.005);
  guard.rotation.y = Math.PI / 2;
  guard.rotation.z = Math.PI * 0.9;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.120, 0.048), gripMat);
  grip.position.set(0, -0.062, 0.062);
  grip.rotation.x = 0.34;
  root.add(guard, grip);

  const muzzle = attachMuzzleRig(root, 0, 0.052, tipZ - 0.008, isMagnum ? 1.55 : 1.0);
  return {
    root,
    ...muzzle,
    cylinderPivot,
    cylinderMesh,
    ejectorRod,
    hammerPivot,
    chamberRounds,
    brassColor: m.brass.color.clone(),
    spentColor: m.spentBrass.color.clone(),
  };
}

// =========================================================================
// 2. 9MM TACTICAL AUTOMATIC PISTOL (Common) — Reciprocating Slide & Drop Mag
// =========================================================================
function buildPistol9mmModel(m) {
  const root = new THREE.Group();

  // Matte polymer lower frame + under-barrel rail + ergonomic grip
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.026, 0.215), m.mattePolymer);
  frame.position.set(0, 0.032, -0.085);
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.036, 0.058), m.mattePolymer);
  guard.position.set(0, 0.004, -0.055);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.031, 0.118, 0.050), m.mattePolymer);
  grip.position.set(0, -0.046, 0.016);
  grip.rotation.x = 0.24;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.0095, 0.19, 8), m.brightSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.056, -0.105);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.007, 8), m.bore);
  bore.position.set(0, 0.056, -0.203);
  bore.rotation.y = Math.PI;
  root.add(frame, guard, grip, barrel, bore);

  // Reciprocating Steel Slide with Tritium 3-dot iron sights!
  const slideGroup = new THREE.Group();
  slideGroup.position.set(0, 0.058, -0.082);
  const slideBody = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.032, 0.225), m.darkSteel);
  const ejPort = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.016, 0.042), m.brightSteel);
  ejPort.position.set(0.010, 0.006, 0.005);
  const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.010, 0.012), m.mattePolymer);
  rearL.position.set(-0.009, 0.020, 0.098);
  const rearR = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.010, 0.012), m.mattePolymer);
  rearR.position.set(0.009, 0.020, 0.098);
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.012, 0.012), m.mattePolymer);
  frontPost.position.set(0, 0.020, -0.102);
  const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.004, 0.004), m.tritium);
  frontDot.position.set(0, 0.024, -0.096);
  slideGroup.add(slideBody, ejPort, rearL, rearR, frontPost, frontDot);
  root.add(slideGroup);

  // Detachable Magazine inside grip (slides down & clicks back in on reload!)
  const magGroup = new THREE.Group();
  magGroup.position.set(0, -0.068, 0.022);
  const magBody = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.105, 0.036), m.steel);
  magBody.rotation.x = 0.24;
  const magBase = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.044), m.mattePolymer);
  magBase.position.set(0, -0.052, 0.012);
  magBase.rotation.x = 0.24;
  magGroup.add(magBody, magBase);
  root.add(magGroup);

  const ejectPoint = new THREE.Object3D();
  ejectPoint.position.set(0.024, 0.064, -0.075);
  root.add(ejectPoint);

  const muzzle = attachMuzzleRig(root, 0, 0.056, -0.212, 0.85);
  return {
    root,
    ...muzzle,
    slideGroup,
    slideBaseZ: -0.082,
    magGroup,
    magBasePos: magGroup.position.clone(),
    ejectPoint,
  };
}

// =========================================================================
// 3. BREAK-ACTION DOUBLE-BARREL 12G SHOTGUN (Uncommon)
// =========================================================================
function buildShotgunModel(m) {
  const root = new THREE.Group();

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.062, 0.14), m.steel);
  receiver.position.set(0, 0.032, 0.02);
  const topLever = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.045), m.brightSteel);
  topLever.position.set(0, 0.067, 0.055);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.095, 0.28), m.wood);
  stock.position.set(0, -0.018, 0.20);
  stock.rotation.x = 0.18;
  root.add(receiver, topLever, stock);

  const barrelBreakPivot = new THREE.Group();
  barrelBreakPivot.position.set(0, 0.012, -0.052);

  const barrelL = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0155, 0.48, 10), m.darkSteel);
  barrelL.rotation.x = Math.PI / 2;
  barrelL.position.set(-0.016, 0.044, -0.24);
  const barrelR = new THREE.Mesh(new THREE.CylinderGeometry(0.0145, 0.0155, 0.48, 10), m.darkSteel);
  barrelR.rotation.x = Math.PI / 2;
  barrelR.position.set(0.016, 0.044, -0.24);
  const centerRib = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.47), m.steel);
  centerRib.position.set(0, 0.057, -0.238);
  const frontBead = new THREE.Mesh(new THREE.SphereGeometry(0.0055, 8, 8), m.orangeSight);
  frontBead.position.set(0, 0.068, -0.468);
  const forend = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.032, 0.21), m.darkWood);
  forend.position.set(0, 0.022, -0.14);

  const boreL = new THREE.Mesh(new THREE.CircleGeometry(0.011, 10), m.bore);
  boreL.position.set(-0.016, 0.044, -0.481);
  boreL.rotation.y = Math.PI;
  const boreR = new THREE.Mesh(new THREE.CircleGeometry(0.011, 10), m.bore);
  boreR.position.set(0.016, 0.044, -0.481);
  boreR.rotation.y = Math.PI;

  const shells = [];
  for (const sx of [-0.016, 0.016]) {
    const shGroup = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.062, 8), m.redShell);
    hull.rotation.x = Math.PI / 2;
    hull.position.set(0, 0, -0.025);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.0128, 0.0128, 0.014, 8), m.brass);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0, 0.004);
    shGroup.add(hull, rim);
    shGroup.position.set(sx, 0.044, 0.002);
    barrelBreakPivot.add(shGroup);
    shells.push(shGroup);
  }

  const ejectPoint = new THREE.Object3D();
  ejectPoint.position.set(0, 0.05, 0.015);
  barrelBreakPivot.add(barrelL, barrelR, centerRib, frontBead, forend, boreL, boreR, ejectPoint);

  const muzzle = attachMuzzleRig(barrelBreakPivot, 0, 0.044, -0.485, 1.45);
  root.add(barrelBreakPivot);

  return { root, ...muzzle, barrelBreakPivot, topLever, shells, ejectPoint };
}

// =========================================================================
// 4. SCRAPYARD 9MM SUBMACHINE GUN (Uncommon) — Stick Mag & Full-Auto Bolt
// =========================================================================
function buildSmgModel(m) {
  const root = new THREE.Group();

  // Welded sheet-metal tubular receiver + perforated barrel shroud + wire stock
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.064, 0.28), m.darkSteel);
  receiver.position.set(0, 0.046, -0.06);
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.19, 10), m.rustMetal);
  shroud.rotation.x = Math.PI / 2;
  shroud.position.set(0, 0.052, -0.285);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.011, 0.12, 8), m.steel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.052, -0.40);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.0075, 8), m.bore);
  bore.position.set(0, 0.052, -0.461);
  bore.rotation.y = Math.PI;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.115, 0.044), m.mattePolymer);
  grip.position.set(0, -0.034, 0.02);
  grip.rotation.x = 0.26;
  const wireTop = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 6), m.steel);
  wireTop.rotation.x = Math.PI / 2;
  wireTop.position.set(0, 0.054, 0.19);
  const wirePad = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.095, 0.018), m.mattePolymer);
  wirePad.position.set(0, 0.018, 0.30);
  root.add(receiver, shroud, barrel, bore, grip, wireTop, wirePad);

  // Peep rear + orange front post (aligned at y=0.088)
  const rearRing = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0028, 6, 12), m.darkSteel);
  rearRing.position.set(0, 0.088, 0.045);
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.018, 0.012), m.darkSteel);
  frontPost.position.set(0, 0.082, -0.365);
  const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.0042, 0.004), m.orangeSight);
  frontDot.position.set(0, 0.089, -0.360);
  root.add(rearRing, frontPost, frontDot);

  // Reciprocating side charging bolt handle
  const slideGroup = new THREE.Group();
  slideGroup.position.set(0.028, 0.058, -0.08);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.034, 8), m.brightSteel);
  handle.rotation.z = Math.PI / 2;
  slideGroup.add(handle);
  root.add(slideGroup);

  // Long 24-round vertical stick magazine (drops & swaps on reload!)
  const magGroup = new THREE.Group();
  magGroup.position.set(0, -0.075, -0.14);
  const magStick = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.21, 0.036), m.mattePolymer);
  magStick.rotation.x = -0.10;
  const magBand = new THREE.Mesh(new THREE.BoxGeometry(0.027, 0.024, 0.039), m.orangeSight);
  magBand.position.y = -0.055;
  magGroup.add(magStick, magBand);
  root.add(magGroup);

  const ejectPoint = new THREE.Object3D();
  ejectPoint.position.set(0.032, 0.058, -0.09);
  root.add(ejectPoint);

  const muzzle = attachMuzzleRig(root, 0, 0.052, -0.466, 0.92);
  return {
    root,
    ...muzzle,
    slideGroup,
    slideBaseZ: -0.08,
    magGroup,
    magBasePos: magGroup.position.clone(),
    ejectPoint,
  };
}

// =========================================================================
// 5. .308 BOLT-ACTION HUNTING RIFLE (Rare)
// =========================================================================
function buildRifleModel(m) {
  const root = new THREE.Group();

  const stockBody = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.058, 0.42), m.wood);
  stockBody.position.set(0, 0.014, -0.04);
  const buttStock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.095, 0.24), m.darkWood);
  buttStock.position.set(0, -0.012, 0.24);
  buttStock.rotation.x = 0.14;
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.046, 0.18), m.darkSteel);
  receiver.position.set(0, 0.052, -0.02);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0145, 0.46, 10), m.steel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.056, -0.32);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.008, 10), m.bore);
  bore.position.set(0, 0.056, -0.551);
  bore.rotation.y = Math.PI;
  root.add(stockBody, buttStock, receiver, barrel, bore);

  const peepRing = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.0032, 8, 16), m.darkSteel);
  peepRing.position.set(0, 0.092, 0.045);
  const peepStem = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.014), m.darkSteel);
  peepStem.position.set(0, 0.076, 0.045);
  const frontHood = new THREE.Mesh(new THREE.TorusGeometry(0.013, 0.0024, 6, 14), m.darkSteel);
  frontHood.position.set(0, 0.090, -0.515);
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.0038, 0.017, 0.010), m.darkSteel);
  frontPost.position.set(0, 0.082, -0.515);
  const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.0036, 0.0036, 0.005), m.tritium);
  frontDot.position.set(0, 0.092, -0.510);
  root.add(peepRing, peepStem, frontHood, frontPost, frontDot);

  const boltGroup = new THREE.Group();
  boltGroup.position.set(0, 0.058, 0.01);
  const boltCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.13, 10), m.brightSteel);
  boltCyl.rotation.x = Math.PI / 2;
  const boltStem = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.044, 8), m.brightSteel);
  boltStem.rotation.z = Math.PI / 2;
  boltStem.position.set(0.024, -0.004, 0.036);
  const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.0105, 10, 10), m.brightSteel);
  boltKnob.position.set(0.046, -0.008, 0.036);
  boltGroup.add(boltCyl, boltStem, boltKnob);
  root.add(boltGroup);

  const clipGroup = new THREE.Group();
  clipGroup.position.set(0, 0.11, -0.03);
  const clipRail = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.052, 0.012), m.steel);
  clipGroup.add(clipRail);
  for (let i = 0; i < 5; i++) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0052, 0.058, 7), m.brass);
    r.rotation.x = Math.PI / 2;
    r.position.set(0, -0.02 + i * 0.01, -0.025);
    clipGroup.add(r);
  }
  clipGroup.visible = false;
  root.add(clipGroup);

  const ejectPoint = new THREE.Object3D();
  ejectPoint.position.set(0.028, 0.068, -0.02);
  root.add(ejectPoint);

  const muzzle = attachMuzzleRig(root, 0, 0.056, -0.555, 1.15);
  return { root, ...muzzle, boltGroup, clipGroup, ejectPoint };
}

// =========================================================================
// 6. TACTICAL 12G PUMP-ACTION SHOTGUN (Rare) — Animated Sliding Pump Forend!
// =========================================================================
function buildPumpShotgunModel(m) {
  const root = new THREE.Group();

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.068, 0.21), m.darkSteel);
  receiver.position.set(0, 0.040, -0.02);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.095, 0.27), m.mattePolymer);
  stock.position.set(0, -0.014, 0.20);
  stock.rotation.x = 0.16;
  const topBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.017, 0.48, 10), m.darkSteel);
  topBarrel.rotation.x = Math.PI / 2;
  topBarrel.position.set(0, 0.056, -0.35);
  const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.28, 8, 1, true, -Math.PI * 0.4, Math.PI * 0.8), m.steel);
  heatShield.rotation.x = Math.PI / 2;
  heatShield.position.set(0, 0.058, -0.29);
  const magTube = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 10), m.steel);
  magTube.rotation.x = Math.PI / 2;
  magTube.position.set(0, 0.024, -0.32);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.012, 10), m.bore);
  bore.position.set(0, 0.056, -0.591);
  bore.rotation.y = Math.PI;
  root.add(receiver, stock, topBarrel, heatShield, magTube, bore);

  // Side saddle spare red 12G shells mounted on receiver!
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.042, 7), m.redShell);
    s.position.set(-0.032, 0.044, -0.06 + i * 0.022);
    root.add(s);
  }

  // Ghost-ring rear + glowing front sight (y=0.088)
  const ghostRing = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0028, 6, 14), m.darkSteel);
  ghostRing.position.set(0, 0.088, 0.05);
  const frontBlade = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.018, 0.014), m.darkSteel);
  frontBlade.position.set(0, 0.082, -0.56);
  const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.0048, 0.0048, 0.005), m.orangeSight);
  frontDot.position.set(0, 0.089, -0.556);
  root.add(ghostRing, frontBlade, frontDot);

  // Sliding Ribbed Pump Forend (animates back & forward after each shot!)
  const pumpGroup = new THREE.Group();
  pumpGroup.position.set(0, 0.022, -0.28);
  const pumpBody = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.175, 10), m.mattePolymer);
  pumpBody.rotation.x = Math.PI / 2;
  pumpGroup.add(pumpBody);
  for (let i = -3; i <= 3; i++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0025, 6, 10), m.darkSteel);
    rib.position.z = i * 0.022;
    pumpGroup.add(rib);
  }
  root.add(pumpGroup);

  const ejectPoint = new THREE.Object3D();
  ejectPoint.position.set(0.032, 0.052, -0.04);
  root.add(ejectPoint);

  const muzzle = attachMuzzleRig(root, 0, 0.056, -0.595, 1.5);
  return { root, ...muzzle, pumpGroup, pumpBaseZ: -0.28, ejectPoint };
}

// =========================================================================
// 7. MILITARY .308 BATTLE RIFLE (Legendary) — Optic Sight & Box Magazine
// =========================================================================
function buildBattleRifleModel(m) {
  const root = new THREE.Group();

  const upperRec = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.058, 0.25), m.oliveAlloy);
  upperRec.position.set(0, 0.048, -0.04);
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.052, 0.26), m.mattePolymer);
  handguard.position.set(0, 0.048, -0.29);
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.010, 0.44), m.darkSteel);
  topRail.position.set(0, 0.080, -0.17);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.24, 10), m.darkSteel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.052, -0.49);
  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.026, 0.055), m.goldAccent);
  brake.position.set(0, 0.052, -0.60);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.0085, 10), m.bore);
  bore.position.set(0, 0.052, -0.629);
  bore.rotation.y = Math.PI;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.11, 0.046), m.mattePolymer);
  grip.position.set(0, -0.032, 0.04);
  grip.rotation.x = 0.26;
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.105, 0.25), m.oliveAlloy);
  stock.position.set(0, 0.012, 0.20);
  root.add(upperRec, handguard, topRail, barrel, brake, bore, grip, stock);

  // Holographic Reflex Optic with crisp glowing green center reticle (aligned at y=0.104!)
  const opticBase = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.088), m.darkSteel);
  opticBase.position.set(0, 0.086, -0.04);
  const opticFrameL = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.034, 0.072), m.darkSteel);
  opticFrameL.position.set(-0.018, 0.106, -0.04);
  const opticFrameR = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.034, 0.072), m.darkSteel);
  opticFrameR.position.set(0.018, 0.106, -0.04);
  const opticFrameTop = new THREE.Mesh(new THREE.BoxGeometry(0.041, 0.006, 0.072), m.goldAccent);
  opticFrameTop.position.set(0, 0.123, -0.04);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.032, 0.028), m.opticGlass);
  glass.position.set(0, 0.106, -0.04);
  const reticleDot = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 6, 6), m.tritium);
  reticleDot.position.set(0, 0.104, -0.04);
  root.add(opticBase, opticFrameL, opticFrameR, opticFrameTop, glass, reticleDot);

  // Reciprocating side charging bolt
  const slideGroup = new THREE.Group();
  slideGroup.position.set(0.028, 0.058, -0.05);
  const boltTab = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.010, 0.014), m.brightSteel);
  slideGroup.add(boltTab);
  root.add(slideGroup);

  // Detachable 10-round .308 Steel Box Magazine
  const magGroup = new THREE.Group();
  magGroup.position.set(0, -0.048, -0.10);
  const magBox = new THREE.Mesh(new THREE.BoxGeometry(0.030, 0.135, 0.068), m.darkSteel);
  const magStripe = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.018, 0.070), m.goldAccent);
  magStripe.position.y = -0.045;
  magGroup.add(magBox, magStripe);
  root.add(magGroup);

  const ejectPoint = new THREE.Object3D();
  ejectPoint.position.set(0.032, 0.056, -0.06);
  root.add(ejectPoint);

  const muzzle = attachMuzzleRig(root, 0, 0.052, -0.635, 1.3);
  return {
    root,
    ...muzzle,
    slideGroup,
    slideBaseZ: -0.05,
    magGroup,
    magBasePos: magGroup.position.clone(),
    ejectPoint,
  };
}

export function buildAllWeaponViewmodels() {
  const m = createMaterials();
  const group = new THREE.Group();
  const models = {
    revolver: buildRevolverModel(m, false),
    pistol_9mm: buildPistol9mmModel(m),
    shotgun: buildShotgunModel(m),
    smg: buildSmgModel(m),
    rifle: buildRifleModel(m),
    pump_shotgun: buildPumpShotgunModel(m),
    battle_rifle: buildBattleRifleModel(m),
    magnum_44: buildRevolverModel(m, true),
  };
  for (const [id, mdl] of Object.entries(models)) {
    mdl.root.visible = id === 'revolver';
    group.add(mdl.root);
  }
  group.visible = false;

  const rig = {
    group,
    models,
    activeId: 'revolver',
    setActive(id) {
      if (!models[id]) return;
      this.activeId = id;
      for (const [k, mdl] of Object.entries(models)) {
        mdl.root.visible = k === id;
      }
    },
    getActive() {
      return models[this.activeId] || models.revolver;
    },
  };
  return rig;
}

/**
 * Physical 3D spent shell casing system supporting Revolver brass, 9mm Pistol/SMG brass,
 * Red 12G Shotgun hulls, .308 Rifle brass, and heavy .44 Magnum brass!
 */
export function createMultiShellCasingSystem(scene) {
  const casings = [];
  const pistolGeo = new THREE.CylinderGeometry(0.0052, 0.0056, 0.024, 7);
  const brassGeo = new THREE.CylinderGeometry(0.0065, 0.0072, 0.036, 7);
  const magnumGeo = new THREE.CylinderGeometry(0.0078, 0.0082, 0.044, 8);
  const rifleGeo = new THREE.CylinderGeometry(0.0055, 0.0072, 0.056, 7);
  const brassMat = new THREE.MeshStandardMaterial({ color: '#e6be53', roughness: 0.24, metalness: 0.94 });
  const redMat = new THREE.MeshStandardMaterial({ color: '#d12638', roughness: 0.42, metalness: 0.12 });

  function makeShellMesh(kind) {
    if (kind === 'shotgun') {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.052, 8), redMat);
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.014, 8), brassMat);
      head.position.y = -0.026;
      g.add(body, head);
      return g;
    }
    if (kind === 'rifle') return new THREE.Mesh(rifleGeo, brassMat);
    if (kind === 'magnum') return new THREE.Mesh(magnumGeo, brassMat);
    if (kind === 'pistol') return new THREE.Mesh(pistolGeo, brassMat);
    return new THREE.Mesh(brassGeo, brassMat);
  }

  return {
    eject(originWorld, cameraQuat, count = 1, kind = 'brass') {
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cameraQuat);
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cameraQuat);
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cameraQuat);
      const n = Math.max(1, Math.min(6, count));

      for (let i = 0; i < n; i++) {
        const mesh = makeShellMesh(kind);
        mesh.position.copy(originWorld);
        mesh.position.addScaledVector(right, (Math.random() - 0.5) * 0.04);
        mesh.position.addScaledVector(up, (Math.random() - 0.5) * 0.03);
        mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        scene.add(mesh);

        const vel = new THREE.Vector3();
        if (kind === 'shotgun') {
          vel
            .addScaledVector(right, (n === 1 ? 1.55 : (i === 0 ? -0.45 : 0.45)) + (Math.random() - 0.5) * 0.25)
            .addScaledVector(up, 1.45 + Math.random() * 0.45)
            .addScaledVector(fwd, (n === 1 ? -0.45 : -1.65) - Math.random() * 0.35);
        } else if (kind === 'rifle' || kind === 'pistol') {
          vel
            .addScaledVector(right, 1.60 + Math.random() * 0.55)
            .addScaledVector(up, 1.25 + Math.random() * 0.45)
            .addScaledVector(fwd, -0.35 + (Math.random() - 0.5) * 0.25);
        } else {
          // Revolver / Magnum cylinder dumps casings left-downward
          vel
            .addScaledVector(right, -0.75 - Math.random() * 0.75)
            .addScaledVector(up, 0.9 + Math.random() * 0.75)
            .addScaledVector(fwd, -0.35 - Math.random() * 0.45);
        }

        casings.push({
          mesh,
          vel,
          spin: new THREE.Vector3((Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20, (Math.random() - 0.5) * 20),
          life: 3.0,
          floorY: originWorld.y - 1.38,
        });
      }
    },
    update(dt) {
      for (let i = casings.length - 1; i >= 0; i--) {
        const c = casings[i];
        c.life -= dt;
        if (c.life <= 0) {
          scene.remove(c.mesh);
          casings.splice(i, 1);
          continue;
        }
        c.vel.y -= 9.8 * dt;
        c.mesh.position.addScaledVector(c.vel, dt);
        c.mesh.rotation.x += c.spin.x * dt;
        c.mesh.rotation.y += c.spin.y * dt;
        c.mesh.rotation.z += c.spin.z * dt;
        if (c.mesh.position.y < c.floorY) {
          c.mesh.position.y = c.floorY;
          c.vel.y = Math.abs(c.vel.y) * 0.34;
          c.vel.x *= 0.62;
          c.vel.z *= 0.62;
          c.spin.multiplyScalar(0.5);
        }
      }
    },
  };
}
