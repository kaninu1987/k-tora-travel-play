import * as THREE from 'three';

/**
 * High-Detail Articulated Enemy Models, Procedural PBR Textures & Animation Suite (v7.0)
 *
 * 6 Distinct Post-Apocalyptic Enemy Archetypes unlocking progressively across Days:
 *   DAY 1+: boar          (変異イノシシ / Mutant Boar)
 *   DAY 1+: raider        (廃墟の略奪者 / Scrap Raider)
 *   DAY 2+: hound         (変異野犬 / Feral Hound)
 *   DAY 3+: sentry        (自律警備タレット / Auto-Sentry)
 *   DAY 4+: heavy_raider  (重装ジャガーノート / Armored Bruiser)
 *   DAY 5+: stalker       (霧の奇形追跡者 / Fog Stalker)
 */

export const ENEMY_CATALOG = Object.freeze({
  boar: {
    kind: 'boar',
    name: '変異イノシシ',
    minDay: 1,
    baseHp: 56,
    hpPerDay: 9,
    speed: 4.5,
    attackRange: 2.35,
    attackDmg: 10,
    attackInterval: 1.15,
    armorMult: 1.0,
    headY: 0.62,
    isRanged: false,
    isBeast: true,
    isTurret: false,
    scrapReward: 8,
    projectileColor: '#ef4444',
  },
  raider: {
    kind: 'raider',
    name: '廃墟の略奪者',
    minDay: 1,
    baseHp: 62,
    hpPerDay: 10,
    speed: 2.85,
    attackRange: 24.0,
    stopRange: 10.5,
    attackDmg: 9,
    attackInterval: 1.35,
    armorMult: 1.0,
    headY: 1.38,
    isRanged: true,
    isBeast: false,
    isTurret: false,
    scrapReward: 14,
    projectileColor: '#ff5232',
  },
  hound: {
    kind: 'hound',
    name: '変異野犬',
    minDay: 2,
    baseHp: 44,
    hpPerDay: 7,
    speed: 6.3,
    attackRange: 2.15,
    attackDmg: 8,
    attackInterval: 0.82,
    armorMult: 1.0,
    headY: 0.56,
    isRanged: false,
    isBeast: true,
    isTurret: false,
    scrapReward: 10,
    projectileColor: '#fbbf24',
  },
  sentry: {
    kind: 'sentry',
    name: '自律警備タレット',
    minDay: 3,
    baseHp: 88,
    hpPerDay: 14,
    speed: 0,
    attackRange: 30.0,
    stopRange: 0,
    attackDmg: 11,
    attackInterval: 1.1,
    armorMult: 0.86,
    headY: 1.12,
    isRanged: true,
    isBeast: false,
    isTurret: true,
    scrapReward: 22,
    projectileColor: '#ff2b2b',
  },
  heavy_raider: {
    kind: 'heavy_raider',
    name: '重装ジャガーノート',
    minDay: 4,
    baseHp: 145,
    hpPerDay: 20,
    speed: 1.95,
    attackRange: 17.5,
    stopRange: 7.5,
    attackDmg: 15,
    attackInterval: 1.65,
    armorMult: 0.68, // Welded steel plate resists body shots; aim for visor or use AP weapon!
    headY: 1.56,
    isRanged: true,
    isBeast: false,
    isTurret: false,
    scrapReward: 34,
    projectileColor: '#ff8a1e',
  },
  stalker: {
    kind: 'stalker',
    name: '霧の奇形追跡者',
    minDay: 5,
    baseHp: 118,
    hpPerDay: 16,
    speed: 4.15,
    attackRange: 16.5,
    stopRange: 2.3, // Charges into melee while spitting toxic spores!
    attackDmg: 13,
    attackInterval: 1.25,
    armorMult: 0.92,
    headY: 1.78,
    isRanged: true,
    isBeast: false,
    isTurret: false,
    scrapReward: 38,
    projectileColor: '#a3e635',
  },
});

export const ENEMY_ORDER = ['boar', 'raider', 'hound', 'sentry', 'heavy_raider', 'stalker'];

/**
 * Progressive day-based enemy selection so new enemy types naturally emerge as the journey deepens!
 */
export function getUnlockedEnemyKinds(day = 1) {
  return ENEMY_ORDER.filter((k) => (ENEMY_CATALOG[k]?.minDay ?? 1) <= Math.max(1, day));
}

export function pickBuildingGuardKind(day = 1, size = 'small', guardIdx = 0) {
  if (day >= 5) {
    if (size === 'large') return guardIdx === 0 ? 'heavy_raider' : 'stalker';
    return guardIdx === 0 ? 'stalker' : 'sentry';
  }
  if (day >= 4) {
    if (size === 'large') return guardIdx === 0 ? 'heavy_raider' : 'sentry';
    return guardIdx === 0 ? 'heavy_raider' : 'raider';
  }
  if (day >= 3) {
    return guardIdx === 1 || size === 'large' ? 'sentry' : 'raider';
  }
  if (day >= 2) {
    return guardIdx === 1 ? 'hound' : 'raider';
  }
  return 'raider';
}

export function pickRoadBeastKind(day = 1, idx = 0) {
  if (day >= 5 && idx % 4 === 3) return 'stalker';
  if (day >= 2 && idx % 2 === 1) return 'hound';
  return 'boar';
}

export function pickRoadblockSquad(day = 1) {
  if (day >= 5) return ['heavy_raider', 'raider', 'sentry', 'stalker'];
  if (day >= 4) return ['heavy_raider', 'raider', 'sentry'];
  if (day >= 3) return ['raider', 'raider', 'sentry'];
  if (day >= 2) return ['raider', 'hound', 'raider'];
  return ['raider', 'raider'];
}

export function pickSalvageSquad(day = 1) {
  if (day >= 5) return ['stalker', 'hound', 'sentry'];
  if (day >= 4) return ['heavy_raider', 'hound'];
  if (day >= 3) return ['hound', 'sentry'];
  if (day >= 2) return ['boar', 'hound'];
  return ['boar', 'raider'];
}

// --- Procedural PBR Canvas Texture Generators (cached once per session) ---
let cachedTextures = null;

function makeCanvasTex(size, drawFn, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function getEnemyTextures() {
  if (cachedTextures) return cachedTextures;

  // 1. Bristled muddy boar hide
  const boarHide = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#3c2e26';
    ctx.fillRect(0, 0, s, s);
    // Mud splatters & scarred mottling
    for (let i = 0; i < 160; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = 6 + Math.random() * 18;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(84, 62, 42, 0.38)' : 'rgba(30, 22, 18, 0.42)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Coarse hair bristles
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      ctx.strokeStyle = i % 4 === 0 ? 'rgba(130, 108, 86, 0.55)' : 'rgba(22, 16, 12, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 4, y + 6 + Math.random() * 9);
      ctx.stroke();
    }
    // Subtle pink-red mutated scars
    ctx.strokeStyle = 'rgba(155, 52, 58, 0.55)';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const sx = 30 + Math.random() * (s - 60);
      const sy = 30 + Math.random() * (s - 60);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 24, sy + 11);
      ctx.stroke();
    }
  });

  // 2. Raider weathered olive-drab & rust-patched scavenged fabric
  const raiderCloth = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#43493a';
    ctx.fillRect(0, 0, s, s);
    // Weave crosshatch
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    for (let i = 0; i < s; i += 4) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(s, i);
      ctx.stroke();
    }
    // Dusty camo blotches + rust/oil stains
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle =
        i % 3 === 0 ? 'rgba(92, 74, 52, 0.42)' : i % 3 === 1 ? 'rgba(38, 42, 34, 0.45)' : 'rgba(118, 60, 32, 0.25)';
      ctx.beginPath();
      ctx.ellipse(Math.random() * s, Math.random() * s, 10 + Math.random() * 24, 6 + Math.random() * 14, Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Stitched canvas pockets / seams
    ctx.strokeStyle = 'rgba(28, 30, 25, 0.65)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 22, 90, 96);
    ctx.strokeRect(142, 22, 92, 96);
  });

  // 3. Mangy feral hound patchy fur + exposed rib shading
  const houndFur = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#5a4332';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(36, 26, 20, 0.5)' : 'rgba(135, 102, 72, 0.36)';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 8 + Math.random() * 18, 0, Math.PI * 2);
      ctx.fill();
    }
    // Rib striations
    for (let r = 0; r < 5; r++) {
      ctx.strokeStyle = 'rgba(26, 16, 12, 0.55)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(40 + r * 36, 65);
      ctx.lineTo(48 + r * 36, 195);
      ctx.stroke();
    }
    for (let i = 0; i < 700; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      ctx.strokeStyle = 'rgba(28, 19, 14, 0.58)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2, y + 7);
      ctx.stroke();
    }
  });

  // 4. Industrial military sentry armor with yellow/black hazard stripes & bolted panels
  const sentryPlate = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#3d464d';
    ctx.fillRect(0, 0, s, s);
    // Scratched gunmetal panels
    ctx.strokeStyle = '#1f252a';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, s - 16, s - 16);
    ctx.beginPath();
    ctx.moveTo(8, s * 0.55);
    ctx.lineTo(s - 8, s * 0.55);
    ctx.stroke();
    // Bottom hazard chevron band
    ctx.save();
    ctx.beginPath();
    ctx.rect(8, s * 0.72, s - 16, s * 0.2);
    ctx.clip();
    ctx.fillStyle = '#d99b18';
    ctx.fillRect(0, s * 0.72, s, s * 0.22);
    ctx.fillStyle = '#181b1f';
    for (let x = -s; x < s * 2; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, s * 0.72);
      ctx.lineTo(x + 16, s * 0.72);
      ctx.lineTo(x - 10, s * 0.94);
      ctx.lineTo(x - 26, s * 0.94);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Rivets & rust streaks
    for (let rx = 20; rx < s; rx += 36) {
      ctx.fillStyle = '#6c7782';
      ctx.beginPath();
      ctx.arc(rx, 20, 3.5, 0, Math.PI * 2);
      ctx.arc(rx, s * 0.55 - 12, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 40; i++) {
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(180, 195, 210, 0.22)' : 'rgba(130, 58, 22, 0.35)';
      ctx.lineWidth = 1.5;
      const sx = Math.random() * s;
      const sy = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + (Math.random() - 0.5) * 26, sy + (Math.random() - 0.5) * 14);
      ctx.stroke();
    }
  });

  // 5. Heavy Juggernaut welded scrap steel armor with warning skull/paint slashes
  const juggernautArmor = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#2b3036';
    ctx.fillRect(0, 0, s, s);
    // Welded overlapping plate lines & orange rust
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(138, 62, 24, 0.38)' : 'rgba(62, 70, 80, 0.35)';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 8 + Math.random() * 20, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#111418';
    ctx.lineWidth = 5;
    ctx.strokeRect(10, 10, s - 20, s - 20);
    // Bold crimson war-paint chevron across chest
    ctx.fillStyle = 'rgba(185, 36, 36, 0.72)';
    ctx.beginPath();
    ctx.moveTo(32, 85);
    ctx.lineTo(128, 138);
    ctx.lineTo(224, 85);
    ctx.lineTo(224, 118);
    ctx.lineTo(128, 172);
    ctx.lineTo(32, 118);
    ctx.closePath();
    ctx.fill();
    // Bright bolts along perimeter
    for (let i = 24; i <= s - 24; i += 34) {
      ctx.fillStyle = '#9aa5b1';
      ctx.beginPath();
      ctx.arc(i, 22, 4, 0, Math.PI * 2);
      ctx.arc(i, s - 22, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  });

  // 6. Pale cracked toxic-fog stalker skin with dark veins & moss-spore patches
  const stalkerSkin = makeCanvasTex(256, (ctx, s) => {
    ctx.fillStyle = '#7b8772';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = i % 3 === 0 ? 'rgba(54, 68, 44, 0.45)' : 'rgba(148, 162, 132, 0.35)';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 8 + Math.random() * 20, 0, Math.PI * 2);
      ctx.fill();
    }
    // Dark organic branching veins
    ctx.strokeStyle = 'rgba(26, 36, 22, 0.65)';
    ctx.lineWidth = 2;
    for (let v = 0; v < 22; v++) {
      let vx = Math.random() * s;
      let vy = Math.random() * s;
      ctx.beginPath();
      ctx.moveTo(vx, vy);
      for (let seg = 0; seg < 4; seg++) {
        vx += (Math.random() - 0.5) * 32;
        vy += 12 + Math.random() * 20;
        ctx.lineTo(vx, vy);
      }
      ctx.stroke();
    }
  });

  cachedTextures = {
    boarHide,
    raiderCloth,
    houndFur,
    sentryPlate,
    juggernautArmor,
    stalkerSkin,
  };
  return cachedTextures;
}

function tagHitbox(obj, isHead = false) {
  obj.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
      if (isHead) child.userData.isHead = true;
    }
  });
}

function makeMat(params, hitMats) {
  const mat = new THREE.MeshStandardMaterial(params);
  if (hitMats) hitMats.push(mat);
  return mat;
}

// =========================================================================
// 1. MUTANT BOAR (変異イノシシ) — Articulated Muscular Quadruped
// =========================================================================
function buildMutantBoar(tex) {
  const root = new THREE.Group();
  const hitMats = [];
  const glowMats = [];

  const hideMat = makeMat({ map: tex.boarHide, roughness: 0.88, metalness: 0.04 }, hitMats);
  const darkBristle = makeMat({ color: '#241a14', roughness: 0.94, metalness: 0.03 }, hitMats);
  const snoutMat = makeMat({ color: '#5c4138', roughness: 0.72, metalness: 0.05 }, hitMats);
  const tuskMat = makeMat({ color: '#ede4cc', roughness: 0.36, metalness: 0.08 }, hitMats);
  const hoofMat = makeMat({ color: '#1b1715', roughness: 0.65, metalness: 0.15 }, hitMats);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#ff4824',
    emissive: '#ff2e10',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  glowMats.push(eyeMat);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.54, 0);
  root.add(bodyPivot);

  // Heavy barrel torso + muscular hunched front shoulder hump + tapered hindquarter
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.64, 8, 12), hideMat);
  torso.rotation.x = Math.PI / 2;
  torso.scale.set(1.02, 1.0, 1.08);
  bodyPivot.add(torso);

  const shoulderHump = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), hideMat);
  shoulderHump.position.set(0, 0.09, 0.26);
  shoulderHump.scale.set(1.04, 0.95, 1.12);
  bodyPivot.add(shoulderHump);

  // Dorsal spine bristle ridge (mutated jagged mane along back!)
  for (let i = 0; i < 6; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.18 - i * 0.014, 5), darkBristle);
    spike.position.set(0, 0.34 - i * 0.018, 0.34 - i * 0.14);
    spike.rotation.x = -0.35;
    bodyPivot.add(spike);
  }

  // Articulated Head & Snout + Curved Tusks (tagged as Headshot Weakpoint!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.05, 0.52);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.42), hideMat);
  skull.position.set(0, 0.02, 0.14);
  const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.145, 0.26, 10), snoutMat);
  snout.rotation.x = Math.PI / 2;
  snout.position.set(0, -0.04, 0.39);
  const snoutDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.03, 10), darkBristle);
  snoutDisk.rotation.x = Math.PI / 2;
  snoutDisk.position.set(0, -0.04, 0.52);
  headPivot.add(skull, snout, snoutDisk);

  // Ears, Glowing Mutant Eyes & Curved Ivory Tusks
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.17, 0.11), darkBristle);
    ear.position.set(s * 0.17, 0.20, 0.06);
    ear.rotation.z = s * -0.45;
    ear.rotation.x = -0.25;

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
    eye.position.set(s * 0.16, 0.09, 0.26);

    // Sweeping upward tusk
    const tuskCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(s * 0.11, -0.09, 0.30),
      new THREE.Vector3(s * 0.21, -0.03, 0.42),
      new THREE.Vector3(s * 0.23, 0.14, 0.46),
    ]);
    const tusk = new THREE.Mesh(new THREE.TubeGeometry(tuskCurve, 8, 0.024, 6, false), tuskMat);
    headPivot.add(ear, eye, tusk);
  }
  tagHitbox(headPivot, true);
  bodyPivot.add(headPivot);

  // Whipping tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.08, -0.54);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.012, 0.28, 6), darkBristle);
  tail.position.set(0, -0.10, -0.06);
  tail.rotation.x = 0.55;
  tailPivot.add(tail);
  bodyPivot.add(tailPivot);

  // 4 Articulated Legs with hooves
  const legDefs = [
    { x: -0.21, z: 0.32, phase: 0 },
    { x: 0.21, z: 0.32, phase: Math.PI },
    { x: -0.20, z: -0.34, phase: Math.PI },
    { x: 0.20, z: -0.34, phase: 0 },
  ];
  const limbs = [];
  for (const d of legDefs) {
    const legPivot = new THREE.Group();
    legPivot.position.set(d.x, -0.12, d.z);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.062, 0.26, 8), hideMat);
    upper.position.y = -0.11;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.045, 0.24, 8), darkBristle);
    lower.position.y = -0.30;
    const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.07, 0.11), hoofMat);
    hoof.position.set(0, -0.41, 0.02);
    legPivot.add(upper, lower, hoof);
    bodyPivot.add(legPivot);
    limbs.push({ pivot: legPivot, phase: d.phase });
  }

  tagHitbox(root, false);
  tagHitbox(headPivot, true);
  root.userData.rig = { kind: 'boar', bodyPivot, headPivot, tailPivot, limbs, hitMats, glowMats };
  return root;
}

// =========================================================================
// 2. SCRAP RAIDER (廃墟の略奪者) — Gas-Masked Armed Humanoid
// =========================================================================
function buildScrapRaider(tex) {
  const root = new THREE.Group();
  const hitMats = [];
  const glowMats = [];

  const clothMat = makeMat({ map: tex.raiderCloth, roughness: 0.86, metalness: 0.06 }, hitMats);
  const pantsMat = makeMat({ color: '#2b2d30', roughness: 0.90, metalness: 0.05 }, hitMats);
  const leatherMat = makeMat({ color: '#3b2619', roughness: 0.82, metalness: 0.10 }, hitMats);
  const rustSteel = makeMat({ color: '#5b4437', roughness: 0.62, metalness: 0.58 }, hitMats);
  const gunSteel = makeMat({ color: '#2f363e', roughness: 0.42, metalness: 0.72 }, hitMats);
  const maskMat = makeMat({ color: '#1f2326', roughness: 0.66, metalness: 0.22 }, hitMats);
  const goggleGlow = new THREE.MeshStandardMaterial({
    color: '#ffb732',
    emissive: '#f59e0b',
    emissiveIntensity: 1.8,
    roughness: 0.18,
  });
  glowMats.push(goggleGlow);

  // Pelvis / Body Pivot
  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.88, 0);
  root.add(bodyPivot);

  // Pelvis / Tactical Belt bridging jacket hem cleanly into combat trousers
  const pelvisBlock = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.23), pantsMat);
  pelvisBlock.position.set(0, -0.02, 0);
  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.075, 0.27), leatherMat);
  belt.position.set(0, 0.03, 0);
  bodyPivot.add(pelvisBlock, belt);

  // Legs (articulated hip pivots)
  const limbs = [];
  for (const [idx, sx] of [-0.135, 0.135].entries()) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sx, -0.02, 0);
    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.30, 6, 10), pantsMat);
    thigh.position.y = -0.22;
    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.12, 0.125), leatherMat);
    kneePad.position.set(0, -0.42, 0.05);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.066, 0.34, 8), pantsMat);
    shin.position.y = -0.60;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.12, 0.26), leatherMat);
    boot.position.set(0, -0.80, 0.05);
    legPivot.add(thigh, kneePad, shin, boot);
    bodyPivot.add(legPivot);
    limbs.push({ pivot: legPivot, phase: idx * Math.PI });
  }

  // Torso jacket + tactical chest pouches + scavenged backpack + rusted left pauldron
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.25), clothMat);
  torso.position.y = 0.28;
  bodyPivot.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.38, 0.28), leatherMat);
  vest.position.set(0, 0.31, 0.01);
  bodyPivot.add(vest);
  for (const px of [-0.14, 0, 0.14]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.06), clothMat);
    pouch.position.set(px, 0.22, 0.165);
    bodyPivot.add(pouch);
  }

  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.18), leatherMat);
  backpack.position.set(0, 0.30, -0.20);
  const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.34, 8), clothMat);
  bedroll.rotation.z = Math.PI / 2;
  bedroll.position.set(0, 0.53, -0.20);
  bodyPivot.add(backpack, bedroll);

  // Welded tire-tread / steel scrap shoulder guard on left side
  const pauldron = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.20, 8, 1, false, 0, Math.PI), rustSteel);
  pauldron.rotation.z = Math.PI / 2;
  pauldron.position.set(-0.26, 0.49, 0);
  bodyPivot.add(pauldron);

  // Head with Gas Mask, Twin Glowing Amber Goggles & Filter Canister (Headshot Weakpoint!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.60, 0.02);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.10, 8), maskMat);
  neck.position.y = 0.03;
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.148, 12, 10), clothMat);
  cranium.position.y = 0.17;
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.162, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), rustSteel);
  helmet.position.y = 0.19;
  const maskFace = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.19, 0.14), maskMat);
  maskFace.position.set(0, 0.14, 0.10);
  const filterCan = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.085, 10), rustSteel);
  filterCan.rotation.x = Math.PI / 2 + 0.3;
  filterCan.position.set(0, 0.08, 0.20);
  headPivot.add(neck, cranium, helmet, maskFace, filterCan);

  for (const sx of [-0.052, 0.052]) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.028, 10), gunSteel);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(sx, 0.18, 0.165);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.030, 10), goggleGlow);
    lens.position.set(sx, 0.18, 0.181);
    headPivot.add(rim, lens);
  }
  tagHitbox(headPivot, true);
  bodyPivot.add(headPivot);

  // Articulated Arms + Aiming Scrap Carbine Rifle
  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.18, 0.45, 0.08);
  const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.064, 0.36, 6, 8), clothMat);
  rightArm.rotation.x = Math.PI * 0.42;
  rightArm.position.set(0.07, -0.05, 0.18);
  const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.060, 0.40, 6, 8), clothMat);
  leftArm.rotation.set(Math.PI * 0.45, 0.45, 0);
  leftArm.position.set(-0.24, -0.06, 0.26);

  // Detailed Carbine Rifle
  const rifleBody = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.42), gunSteel);
  rifleBody.position.set(-0.04, -0.02, 0.32);
  const rifleStock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.09, 0.24), leatherMat);
  rifleStock.position.set(-0.04, -0.04, 0.06);
  const rifleBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.36, 8), gunSteel);
  rifleBarrel.rotation.x = Math.PI / 2;
  rifleBarrel.position.set(-0.04, 0.005, 0.64);
  const rifleMag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.065), rustSteel);
  rifleMag.position.set(-0.04, -0.11, 0.38);
  rifleMag.rotation.x = 0.24;

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(-0.04, 0.005, 0.84);
  weaponPivot.add(rightArm, leftArm, rifleBody, rifleStock, rifleBarrel, rifleMag, muzzlePoint);
  bodyPivot.add(weaponPivot);

  tagHitbox(root, false);
  tagHitbox(headPivot, true);
  root.userData.rig = { kind: 'raider', bodyPivot, headPivot, limbs, weaponPivot, muzzlePoint, hitMats, glowMats };
  return root;
}

// =========================================================================
// 3. FERAL HOUND (変異野犬 / DAY 2+) — Fast Sleek Predatory Rusher
// =========================================================================
function buildFeralHound(tex) {
  const root = new THREE.Group();
  const hitMats = [];
  const glowMats = [];

  const furMat = makeMat({ map: tex.houndFur, roughness: 0.90, metalness: 0.03 }, hitMats);
  const darkFur = makeMat({ color: '#261b14', roughness: 0.94, metalness: 0.02 }, hitMats);
  const fangMat = makeMat({ color: '#f3ede0', roughness: 0.32, metalness: 0.05 }, hitMats);
  const gumMat = makeMat({ color: '#7a252d', roughness: 0.55 }, hitMats);
  const eyeMat = new THREE.MeshStandardMaterial({
    color: '#ffe047',
    emissive: '#f59e0b',
    emissiveIntensity: 2.3,
    roughness: 0.18,
  });
  glowMats.push(eyeMat);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.52, 0);
  root.add(bodyPivot);

  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 0.34, 6, 10), furMat);
  chest.rotation.x = Math.PI / 2;
  chest.position.set(0, 0.04, 0.18);
  const waist = new THREE.Mesh(new THREE.CapsuleGeometry(0.14, 0.38, 6, 10), furMat);
  waist.rotation.x = Math.PI / 2;
  waist.position.set(0, 0.01, -0.16);
  const mane = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.36), darkFur);
  mane.position.set(0, 0.19, 0.20);
  bodyPivot.add(chest, waist, mane);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.10, 0.42);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.135, 0.22, 8), furMat);
  neck.rotation.x = Math.PI * 0.32;
  neck.position.set(0, 0.02, 0.05);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.26), furMat);
  skull.position.set(0, 0.10, 0.18);
  const upperSnout = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.095, 0.24), darkFur);
  upperSnout.position.set(0, 0.075, 0.38);

  const jawPivot = new THREE.Group();
  jawPivot.position.set(0, 0.02, 0.26);
  const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.21), gumMat);
  lowerJaw.position.set(0, -0.01, 0.10);
  jawPivot.add(lowerJaw);
  for (const sx of [-0.04, 0.04]) {
    const fangU = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.055, 5), fangMat);
    fangU.rotation.x = Math.PI;
    fangU.position.set(sx, 0.015, 0.44);
    headPivot.add(fangU);
    const fangL = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.045, 5), fangMat);
    fangL.position.set(sx, 0.03, 0.17);
    jawPivot.add(fangL);
  }
  headPivot.add(neck, skull, upperSnout, jawPivot);

  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 5), darkFur);
    ear.position.set(s * 0.095, 0.25, 0.14);
    ear.rotation.z = s * -0.25;
    ear.rotation.x = 0.18;
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(s * 0.088, 0.13, 0.29);
    headPivot.add(ear, eye);
  }
  tagHitbox(headPivot, true);
  bodyPivot.add(headPivot);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0.05, -0.40);
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.014, 0.44, 6), darkFur);
  tail.rotation.x = 0.95;
  tail.position.set(0, -0.08, -0.18);
  tailPivot.add(tail);
  bodyPivot.add(tailPivot);

  const limbs = [];
  const legDefs = [
    { x: -0.155, z: 0.28, phase: 0 },
    { x: 0.155, z: 0.28, phase: 0.4 },
    { x: -0.145, z: -0.32, phase: Math.PI },
    { x: 0.145, z: -0.32, phase: Math.PI + 0.4 },
  ];
  for (const d of legDefs) {
    const legPivot = new THREE.Group();
    legPivot.position.set(d.x, -0.05, d.z);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.060, 0.044, 0.28, 7), furMat);
    upper.position.y = -0.13;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.030, 0.26, 7), darkFur);
    lower.position.y = -0.34;
    const paw = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.045, 0.11), darkFur);
    paw.position.set(0, -0.46, 0.03);
    legPivot.add(upper, lower, paw);
    bodyPivot.add(legPivot);
    limbs.push({ pivot: legPivot, phase: d.phase });
  }

  tagHitbox(root, false);
  tagHitbox(headPivot, true);
  root.userData.rig = { kind: 'hound', bodyPivot, headPivot, jawPivot, tailPivot, limbs, hitMats, glowMats };
  return root;
}

// =========================================================================
// 4. AUTO-SENTRY TURRET (自律警備タレット / DAY 3+) — Industrial Twin-Barrel
// =========================================================================
function buildAutoSentry(tex) {
  const root = new THREE.Group();
  const hitMats = [];
  const glowMats = [];

  const armorMat = makeMat({ map: tex.sentryPlate, roughness: 0.50, metalness: 0.65 }, hitMats);
  const darkMetal = makeMat({ color: '#1f2429', roughness: 0.46, metalness: 0.78 }, hitMats);
  const chromeMat = makeMat({ color: '#94a3b8', roughness: 0.28, metalness: 0.88 }, hitMats);
  const eyeGlow = new THREE.MeshStandardMaterial({
    color: '#ff2b2b',
    emissive: '#ef4444',
    emissiveIntensity: 2.8,
    roughness: 0.15,
  });
  glowMats.push(eyeGlow);

  // Heavy Braced Outward-Splayed Tripod Base planted squarely on foot pads!
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 0.22, 10), darkMetal);
  hub.position.y = 0.74;
  root.add(hub);

  for (let i = 0; i < 3; i++) {
    const ang = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const legWrap = new THREE.Group();
    legWrap.rotation.y = ang;
    // Splay outward from hub (z=0.14, y=0.72) down to foot pad (z=0.56, y=0.04)!
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.84, 0.095), darkMetal);
    leg.position.set(0, 0.39, 0.34);
    leg.rotation.x = -0.54;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.42, 6), chromeMat);
    strut.position.set(0, 0.44, 0.24);
    strut.rotation.x = -1.18;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.13, 0.06, 8), armorMat);
    foot.position.set(0, 0.03, 0.56);
    legWrap.add(leg, strut, foot);
    root.add(legWrap);
  }

  const turretHead = new THREE.Group();
  turretHead.position.set(0, 0.96, 0);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.14, 12), chromeMat);
  collar.position.y = -0.06;
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.36, 0.62), armorMat);
  housing.position.set(0, 0.14, -0.04);
  const ammoBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, 0.30), darkMetal);
  ammoBox.position.set(-0.34, 0.08, -0.02);
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.48, 6), chromeMat);
  antenna.position.set(0.20, 0.52, -0.22);
  turretHead.add(collar, housing, ammoBox, antenna);

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.37, 0.14);
  const sensorBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.22), darkMetal);
  const lensRim = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.05, 12), chromeMat);
  lensRim.rotation.x = Math.PI / 2;
  lensRim.position.set(0, 0, 0.11);
  const lensEye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), eyeGlow);
  lensEye.position.set(0, 0, 0.13);
  headPivot.add(sensorBox, lensRim, lensEye);
  tagHitbox(headPivot, true);
  turretHead.add(headPivot);

  const laserMat = new THREE.MeshBasicMaterial({
    color: '#ff2b2b',
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const laserBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 12.0, 6), laserMat);
  laserBeam.rotation.x = Math.PI / 2;
  laserBeam.position.set(0, 0.37, 6.26);
  turretHead.add(laserBeam);

  const barrels = [];
  for (const sx of [-0.12, 0.12]) {
    const bGroup = new THREE.Group();
    bGroup.position.set(sx, 0.13, 0.26);
    const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.28, 10), darkMetal);
    shroud.rotation.x = Math.PI / 2;
    shroud.position.z = 0.14;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.030, 0.56, 10), chromeMat);
    tube.rotation.x = Math.PI / 2;
    tube.position.z = 0.38;
    const brake = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.08, 8), darkMetal);
    brake.rotation.x = Math.PI / 2;
    brake.position.z = 0.67;
    bGroup.add(shroud, tube, brake);
    turretHead.add(bGroup);
    barrels.push(bGroup);
  }

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.13, 0.96);
  turretHead.add(muzzlePoint);
  root.add(turretHead);

  tagHitbox(root, false);
  tagHitbox(headPivot, true);
  root.userData.rig = {
    kind: 'sentry',
    bodyPivot: turretHead,
    turretHead,
    headPivot,
    barrels,
    laserBeam,
    muzzlePoint,
    hitMats,
    glowMats,
  };
  return root;
}

// =========================================================================
// 5. ARMORED BRUISER / JUGGERNAUT (重装ジャガーノート / DAY 4+)
// =========================================================================
function buildHeavyRaider(tex) {
  const root = new THREE.Group();
  const hitMats = [];
  const glowMats = [];

  const armorMat = makeMat({ map: tex.juggernautArmor, roughness: 0.54, metalness: 0.66 }, hitMats);
  const underSuit = makeMat({ color: '#24272b', roughness: 0.88, metalness: 0.08 }, hitMats);
  const gunMetal = makeMat({ color: '#282d33', roughness: 0.38, metalness: 0.78 }, hitMats);
  const brassMat = makeMat({ color: '#c89b3c', roughness: 0.32, metalness: 0.85 }, hitMats);
  const visorGlow = new THREE.MeshStandardMaterial({
    color: '#ff6d1f',
    emissive: '#ff4d00',
    emissiveIntensity: 2.2,
    roughness: 0.2,
  });
  glowMats.push(visorGlow);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 0.96, 0);
  root.add(bodyPivot);

  // Armored pelvis tasset belt bridging cuirass & legs cleanly
  const pelvisArmor = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.20, 0.34), armorMat);
  pelvisArmor.position.set(0, -0.02, 0.01);
  const beltBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.06), brassMat);
  beltBuckle.position.set(0, 0.02, 0.19);
  bodyPivot.add(pelvisArmor, beltBuckle);

  const limbs = [];
  for (const [idx, sx] of [-0.18, 0.18].entries()) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sx, -0.04, 0);
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.24), underSuit);
    thigh.position.y = -0.22;
    const thighPlate = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.27), armorMat);
    thighPlate.position.set(0, -0.22, 0.02);
    const greave = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.42, 0.24), armorMat);
    greave.position.set(0, -0.62, 0.02);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.32), gunMetal);
    boot.position.set(0, -0.86, 0.06);
    legPivot.add(thigh, thighPlate, greave, boot);
    bodyPivot.add(legPivot);
    limbs.push({ pivot: legPivot, phase: idx * Math.PI });
  }

  const cuirass = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.66, 0.38), armorMat);
  cuirass.position.y = 0.34;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 10, 1, true), armorMat);
  collar.position.set(0, 0.68, 0.02);
  const backPack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.24), gunMetal);
  backPack.position.set(0, 0.36, -0.28);
  bodyPivot.add(cuirass, collar, backPack);

  for (const s of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.30, 0.36), armorMat);
    pauldron.position.set(s * 0.40, 0.56, 0);
    pauldron.rotation.z = s * -0.22;
    bodyPivot.add(pauldron);
  }

  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.68, 0.02);
  const helmDome = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 10), armorMat);
  helmDome.position.y = 0.19;
  const faceShield = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.16), armorMat);
  faceShield.position.set(0, 0.17, 0.14);
  const visorSlit = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.038, 0.03), visorGlow);
  visorSlit.position.set(0, 0.20, 0.22);
  headPivot.add(helmDome, faceShield, visorSlit);
  tagHitbox(headPivot, true);
  bodyPivot.add(headPivot);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0.26, 0.46, 0.10);
  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.44), armorMat);
  armR.position.set(0.06, -0.06, 0.22);
  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.48), armorMat);
  armL.position.set(-0.34, -0.08, 0.30);
  armL.rotation.y = 0.42;

  const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.13, 0.46), gunMetal);
  gunBody.position.set(-0.06, -0.04, 0.36);
  const drumMag = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.10, 12), brassMat);
  drumMag.rotation.z = Math.PI / 2;
  drumMag.position.set(-0.06, -0.15, 0.42);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.038, 0.44, 10), gunMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(-0.06, -0.01, 0.72);

  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(-0.06, -0.01, 0.96);
  weaponPivot.add(armR, armL, gunBody, drumMag, barrel, muzzlePoint);
  bodyPivot.add(weaponPivot);

  root.scale.setScalar(1.08);
  tagHitbox(root, false);
  tagHitbox(headPivot, true);
  root.userData.rig = { kind: 'heavy_raider', bodyPivot, headPivot, limbs, weaponPivot, muzzlePoint, hitMats, glowMats };
  return root;
}

// =========================================================================
// 6. FOG STALKER (霧の奇形追跡者 / DAY 5+) — Tall Eerie Spore-Lit Mutant
// =========================================================================
function buildFogStalker(tex) {
  const root = new THREE.Group();
  const hitMats = [];
  const glowMats = [];

  const skinMat = makeMat({ map: tex.stalkerSkin, roughness: 0.78, metalness: 0.04 }, hitMats);
  const darkTendon = makeMat({ color: '#2b3326', roughness: 0.85, metalness: 0.06 }, hitMats);
  const sporeGlow = new THREE.MeshStandardMaterial({
    color: '#c4f542',
    emissive: '#84cc16',
    emissiveIntensity: 2.3,
    roughness: 0.25,
  });
  glowMats.push(sporeGlow);

  const bodyPivot = new THREE.Group();
  bodyPivot.position.set(0, 1.08, 0);
  root.add(bodyPivot);

  // Organic pelvis & clavicle tendon bridges so limbs flow seamlessly from skeleton
  const pelvisBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.18, 6, 8), darkTendon);
  pelvisBridge.rotation.z = Math.PI / 2;
  pelvisBridge.position.set(0, 0.02, 0);
  const clavicleBridge = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.34, 6, 8), skinMat);
  clavicleBridge.rotation.z = Math.PI / 2;
  clavicleBridge.position.set(0, 0.64, 0.05);
  bodyPivot.add(pelvisBridge, clavicleBridge);

  const limbs = [];
  for (const [idx, sx] of [-0.15, 0.15].entries()) {
    const legPivot = new THREE.Group();
    legPivot.position.set(sx, 0, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.048, 0.56, 8), skinMat);
    upper.position.set(0, -0.26, 0.04);
    upper.rotation.x = -0.16;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.036, 0.58, 8), darkTendon);
    lower.position.set(0, -0.78, -0.02);
    lower.rotation.x = 0.12;
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.06, 0.24), darkTendon);
    foot.position.set(0, -1.05, 0.06);
    legPivot.add(upper, lower, foot);
    bodyPivot.add(legPivot);
    limbs.push({ pivot: legPivot, phase: idx * Math.PI });
  }

  // Gaunt Elongated Spine, Hunched Ribcage & Glowing Bioluminescent Spore Nodules
  const abdomen = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.42, 8), darkTendon);
  abdomen.position.y = 0.20;
  const ribcage = new THREE.Mesh(new THREE.CapsuleGeometry(0.20, 0.34, 6, 10), skinMat);
  ribcage.position.set(0, 0.52, 0.05);
  ribcage.rotation.x = 0.24;
  bodyPivot.add(abdomen, ribcage);

  // Glowing spore sacs along hunched shoulders & spine
  const sporeCoords = [
    [-0.18, 0.66, -0.06, 0.075],
    [0.19, 0.62, -0.04, 0.068],
    [0.0, 0.74, -0.12, 0.082],
    [-0.08, 0.50, -0.14, 0.056],
    [0.10, 0.46, -0.13, 0.052],
  ];
  for (const [sx, sy, sz, sr] of sporeCoords) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(sr, 8, 8), sporeGlow);
    bulb.position.set(sx, sy, sz);
    bodyPivot.add(bulb);
  }

  // Creepy Elongated Tilted Head with 3 Glowing Eyes (Headshot Weakpoint!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.76, 0.14);
  const longNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.075, 0.22, 8), skinMat);
  longNeck.rotation.x = 0.35;
  longNeck.position.set(0, 0.06, 0.04);
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 10), skinMat);
  cranium.scale.set(0.84, 1.24, 1.05);
  cranium.position.set(0, 0.21, 0.10);
  headPivot.add(longNeck, cranium);

  // 3 Unsettling Asymmetric Glowing Lime Eyes
  const eyePositions = [
    [-0.055, 0.22, 0.23, 0.028],
    [0.055, 0.21, 0.23, 0.026],
    [0.005, 0.29, 0.22, 0.022],
  ];
  for (const [ex, ey, ez, er] of eyePositions) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 8, 8), sporeGlow);
    eye.position.set(ex, ey, ez);
    headPivot.add(eye);
  }
  const muzzlePoint = new THREE.Object3D();
  muzzlePoint.position.set(0, 0.14, 0.28);
  headPivot.add(muzzlePoint);
  tagHitbox(headPivot, true);
  bodyPivot.add(headPivot);

  // Overly Long Clawed Arms
  const arms = [];
  for (const [idx, s] of [-1, 1].entries()) {
    const armPivot = new THREE.Group();
    armPivot.position.set(s * 0.26, 0.64, 0.06);
    const upperA = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.038, 0.56, 7), skinMat);
    upperA.position.set(s * 0.03, -0.26, 0.06);
    upperA.rotation.x = -0.22;
    const foreA = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.028, 0.62, 7), darkTendon);
    foreA.position.set(s * 0.04, -0.78, 0.24);
    foreA.rotation.x = -0.42;
    // 3 Long Scythe-like Claws
    for (let c = -1; c <= 1; c++) {
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.22, 5), darkTendon);
      claw.position.set(s * 0.04 + c * 0.028, -1.10, 0.36);
      claw.rotation.x = 2.4;
      armPivot.add(claw);
    }
    armPivot.add(upperA, foreA);
    bodyPivot.add(armPivot);
    arms.push({ pivot: armPivot, side: s, phase: idx * Math.PI });
  }

  tagHitbox(root, false);
  tagHitbox(headPivot, true);
  root.userData.rig = { kind: 'stalker', bodyPivot, headPivot, limbs, arms, muzzlePoint, hitMats, glowMats };
  return root;
}

/**
 * Factory creating a fresh articulated 3D enemy rig with its own bone references & hit materials.
 * Always call this directly rather than `.clone(true)` so each enemy animates & flashes independently!
 */
export function createEnemyRig(kind) {
  const tex = getEnemyTextures();
  switch (kind) {
    case 'raider':
      return buildScrapRaider(tex);
    case 'hound':
      return buildFeralHound(tex);
    case 'sentry':
      return buildAutoSentry(tex);
    case 'heavy_raider':
      return buildHeavyRaider(tex);
    case 'stalker':
      return buildFogStalker(tex);
    case 'boar':
    default:
      return buildMutantBoar(tex);
  }
}

/**
 * Unified enemy entity factory used by worldBuilder, buildingGenerator, and roadsideEvents.
 */
export function createEnemyEntity(kind, opts = {}) {
  const spec = ENEMY_CATALOG[kind] || ENEMY_CATALOG.boar;
  const day = opts.day ?? 1;
  const hpMult = opts.hpMult ?? 1.0;
  const maxHp = Math.round((spec.baseHp + (day - 1) * spec.hpPerDay) * hpMult);
  const mesh = createEnemyRig(spec.kind);
  const x = opts.x ?? 0;
  const y = opts.y ?? 0;
  const z = opts.z ?? 0;
  mesh.position.set(x, y, z);

  return {
    id: opts.id || `en_${spec.kind}_${Date.now().toString(36)}_${Math.floor(Math.random() * 9999)}`,
    kind: spec.kind,
    name: spec.name,
    mesh,
    hp: maxHp,
    maxHp,
    alive: true,
    speed: opts.speed ?? spec.speed,
    attackRange: spec.attackRange,
    stopRange: spec.stopRange ?? spec.attackRange,
    attackDmg: spec.attackDmg,
    attackInterval: spec.attackInterval,
    armorMult: spec.armorMult,
    headY: spec.headY,
    isRanged: spec.isRanged,
    isBeast: spec.isBeast,
    isTurret: spec.isTurret,
    scrapReward: spec.scrapReward,
    projectileColor: spec.projectileColor,
    attackCooldown: opts.attackCooldown ?? (0.75 + Math.random() * 0.55),
    hitFlash: 0,
    flinchTimer: 0,
    recoilTimer: 0,
    dyingTimer: 0,
    deathDir: Math.random() < 0.5 ? 1 : -1,
    animPhase: Math.random() * Math.PI * 2,
    baseY: y,
    isInterior: Boolean(opts.isInterior),
    isRoamingRoadBeast: opts.isRoamingRoadBeast ?? spec.isBeast,
    roamCenterX: opts.roamCenterX ?? x,
    roamPhase: opts.roamPhase ?? Math.random() * Math.PI * 2,
    roamAmp: opts.roamAmp ?? 4.2,
  };
}

/**
 * Per-frame procedural skeletal animation for all 6 enemy types:
 * - Walk / Gallop / Stalk limb cycles & breathing
 * - Turret scanning sweep & twin-barrel recoil
 * - Attack recoil kick & hit-flinch stagger
 * - Dramatic dying collapse (falls over / turret slumps) before fading cleanly
 */
export function updateEnemyAnimation(enemy, dt, simTime, isMoving = false) {
  const rig = enemy?.mesh?.userData?.rig;
  if (!rig) return;

  // Hit-flash emissive pulse
  if (enemy.hitFlash > 0) {
    enemy.hitFlash = Math.max(0, enemy.hitFlash - dt * 5.0);
  }
  const flash = enemy.hitFlash || 0;
  for (const mat of rig.hitMats) {
    mat.emissive.setRGB(flash * 0.85, flash * 0.16, flash * 0.08);
    mat.emissiveIntensity = flash > 0.01 ? 1.0 : 0.0;
  }

  // Dying Collapse Animation!
  if (!enemy.alive) {
    enemy.dyingTimer = (enemy.dyingTimer || 0) + dt;
    const t = Math.min(1, enemy.dyingTimer / 0.58);
    const ease = 1 - Math.pow(1 - t, 3);
    if (rig.kind === 'sentry') {
      if (rig.turretHead) {
        rig.turretHead.rotation.x = ease * 0.68;
        rig.turretHead.rotation.z = ease * 0.25 * (enemy.deathDir || 1);
      }
      if (rig.laserBeam) rig.laserBeam.visible = false;
      for (const gm of rig.glowMats) gm.emissiveIntensity = Math.max(0, 2.5 * (1 - ease));
    } else {
      // Tip sideways/back onto the ground cleanly!
      enemy.mesh.rotation.x = -ease * (Math.PI * 0.48);
      enemy.mesh.rotation.z = ease * 0.35 * (enemy.deathDir || 1);
      enemy.mesh.position.y = enemy.baseY + Math.sin(ease * Math.PI) * 0.14 - ease * 0.12;
      for (const gm of rig.glowMats) gm.emissiveIntensity = Math.max(0, 2.0 * (1 - ease));
    }
    // Keep downed corpse briefly visible for satisfying combat feedback, then hide cleanly
    if (enemy.dyingTimer > 4.2) {
      enemy.mesh.visible = false;
    }
    return;
  }

  if (enemy.flinchTimer > 0) enemy.flinchTimer = Math.max(0, enemy.flinchTimer - dt * 5.2);
  if (enemy.recoilTimer > 0) enemy.recoilTimer = Math.max(0, enemy.recoilTimer - dt * 5.5);

  const flinch = Math.sin((enemy.flinchTimer || 0) * Math.PI) * 0.26;
  const recoil = Math.sin((enemy.recoilTimer || 0) * Math.PI);

  if (rig.kind === 'boar' || rig.kind === 'hound') {
    const strideRate = rig.kind === 'hound' ? (isMoving ? 15.0 : 2.8) : (isMoving ? 10.5 : 2.2);
    enemy.animPhase = (enemy.animPhase || 0) + dt * strideRate;
    const amp = isMoving ? (rig.kind === 'hound' ? 0.72 : 0.52) : 0.04;
    for (const l of rig.limbs) {
      l.pivot.rotation.x = Math.sin(enemy.animPhase + l.phase) * amp;
    }
    const baseBodyY = rig.kind === 'hound' ? 0.52 : 0.54;
    rig.bodyPivot.position.y = baseBodyY + (isMoving ? Math.abs(Math.sin(enemy.animPhase)) * 0.08 : Math.sin(simTime * 3) * 0.015);
    rig.bodyPivot.rotation.x = (isMoving ? Math.cos(enemy.animPhase) * 0.09 : 0) - flinch * 0.8 + recoil * 0.22;
    rig.headPivot.rotation.x = (isMoving ? -0.08 : Math.sin(simTime * 2.4) * 0.06) + recoil * 0.35;
    if (rig.jawPivot) {
      rig.jawPivot.rotation.x = recoil > 0.05 ? 0.45 * recoil : isMoving ? 0.14 + Math.abs(Math.sin(enemy.animPhase)) * 0.14 : 0.04;
    }
    if (rig.tailPivot) {
      rig.tailPivot.rotation.y = Math.sin(simTime * (isMoving ? 14 : 4)) * 0.35;
    }
    return;
  }

  if (rig.kind === 'sentry') {
    // Sweeping turret radar scan when idle + barrel recoil when firing
    if (!isMoving) {
      rig.turretHead.rotation.y = Math.sin(simTime * 1.15 + (enemy.animPhase || 0)) * 0.55;
    } else {
      rig.turretHead.rotation.y *= 0.85;
    }
    rig.turretHead.rotation.x = -recoil * 0.09 - flinch * 0.15;
    if (rig.barrels) {
      rig.barrels[0].position.z = 0.26 - recoil * 0.11;
      rig.barrels[1].position.z = 0.26 - recoil * 0.08;
    }
    return;
  }

  if (rig.kind === 'raider' || rig.kind === 'heavy_raider') {
    const strideRate = rig.kind === 'heavy_raider' ? (isMoving ? 5.6 : 1.8) : (isMoving ? 8.2 : 2.1);
    enemy.animPhase = (enemy.animPhase || 0) + dt * strideRate;
    const amp = isMoving ? (rig.kind === 'heavy_raider' ? 0.38 : 0.54) : 0.02;
    for (const l of rig.limbs) {
      l.pivot.rotation.x = Math.sin(enemy.animPhase + l.phase) * amp;
    }
    const baseY = rig.kind === 'heavy_raider' ? 0.96 : 0.88;
    rig.bodyPivot.position.y = baseY + (isMoving ? Math.abs(Math.sin(enemy.animPhase)) * 0.05 : Math.sin(simTime * 2.6) * 0.014);
    rig.bodyPivot.rotation.x = -flinch;
    rig.bodyPivot.rotation.z = isMoving ? Math.sin(enemy.animPhase) * 0.05 : 0;
    rig.headPivot.rotation.y = Math.sin(simTime * 1.6 + (enemy.animPhase || 0) * 0.1) * 0.08;
    if (rig.weaponPivot) {
      rig.weaponPivot.rotation.x = -recoil * 0.28 + Math.sin(simTime * 2.4) * 0.025;
      rig.weaponPivot.position.z = 0.08 - recoil * 0.07;
    }
    return;
  }

  if (rig.kind === 'stalker') {
    const strideRate = isMoving ? 9.4 : 2.0;
    enemy.animPhase = (enemy.animPhase || 0) + dt * strideRate;
    const amp = isMoving ? 0.58 : 0.04;
    for (const l of rig.limbs) {
      l.pivot.rotation.x = Math.sin(enemy.animPhase + l.phase) * amp;
    }
    rig.bodyPivot.position.y = 1.08 + (isMoving ? Math.abs(Math.sin(enemy.animPhase)) * 0.09 : Math.sin(simTime * 2.3) * 0.03);
    rig.bodyPivot.rotation.z = Math.sin(simTime * 2.1 + (enemy.animPhase || 0) * 0.15) * 0.11;
    rig.bodyPivot.rotation.x = (isMoving ? 0.18 : 0.06) - flinch + recoil * 0.26;
    // Twitchy unsettling tilted head
    rig.headPivot.rotation.z = Math.sin(simTime * 3.7) * 0.26;
    rig.headPivot.rotation.x = recoil * 0.32;
    if (rig.arms) {
      for (const a of rig.arms) {
        a.pivot.rotation.x = -0.35 + Math.sin(enemy.animPhase + a.phase) * (isMoving ? 0.65 : 0.16) - recoil * 0.65;
        a.pivot.rotation.z = a.side * (0.14 + Math.sin(simTime * 2.8 + a.phase) * 0.08);
      }
    }
    // Pulsing toxic spore glow
    const pulse = 1.85 + Math.sin(simTime * 4.5 + (enemy.animPhase || 0)) * 0.55;
    for (const gm of rig.glowMats) gm.emissiveIntensity = pulse;
  }
}
