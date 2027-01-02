import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getPbrMaterialSuite } from './pbrMaterials.js';

/**
 * Commercial-Grade Organic Environment Suite:
 *  - Realistic Japanese Cedar (杉) trees built from flared bark trunks +
 *    helical branching alpha-cutout pine-needle bough cards with baked vertex AO
 *  - Distant forested mountain billboard sprites (1 draw call for 420+ far trees)
 *  - Continuous 3D sculpted FBM mountain valley & roadside embankments (zero cone peaks!)
 *  - Instanced roadside tall grass, Japanese ferns & wildflowers along shoulders
 *  - Sagging catenary overhead power lines between utility poles
 */

let cachedFoliageAssets = null;

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function fbm2(x, z) {
  const n1 = Math.sin(x * 0.032 + z * 0.021) * Math.cos(z * 0.027 - x * 0.019);
  const n2 = Math.sin(x * 0.075 - z * 0.064 + 1.3) * Math.cos(x * 0.058 + z * 0.082) * 0.5;
  const n3 = Math.sin(x * 0.17 + z * 0.14 + 2.7) * 0.25;
  return (n1 + n2 + n3) / 1.75;
}

/**
 * Procedural 512x512 painted Japanese Cedar (Sugi) branching bough alpha-cutout texture.
 */
function createCedarBoughTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 512);
  const rand = seededRand(4049);

  // Main woody central stem
  ctx.strokeStyle = '#3a2719';
  ctx.lineCap = 'round';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(256, 498);
  ctx.quadraticCurveTo(250, 290, 256, 48);
  ctx.stroke();

  // Secondary branching twigs radiating outward like real Cryptomeria japonica
  const twigs = [];
  for (let i = 0; i < 22; i++) {
    const t = i / 21;
    const baseY = 472 - t * 405;
    const span = (1 - t * 0.72) * (170 + rand() * 55);
    for (const side of [-1, 1]) {
      const endX = 256 + side * span * (0.75 + rand() * 0.3);
      const endY = baseY - (45 + rand() * 52) * (1 - t * 0.25);
      const midX = (256 + endX) * 0.5 + side * 14;
      const midY = (baseY + endY) * 0.5 + 14;
      ctx.strokeStyle = '#47301f';
      ctx.lineWidth = Math.max(2.5, (1 - t * 0.65) * 6.5);
      ctx.beginPath();
      ctx.moveTo(256, baseY);
      ctx.quadraticCurveTo(midX, midY, endX, endY);
      ctx.stroke();
      twigs.push({ x0: 256, y0: baseY, mx: midX, my: midY, x1: endX, y1: endY, t, side });
    }
  }

  // Dense layered pine-needle frond sprays (dark inner shadow -> rich forest green -> sunlit tips)
  const drawNeedleFan = (x, y, ang, len, col, width) => {
    ctx.strokeStyle = col;
    ctx.lineWidth = width;
    for (let k = -4; k <= 4; k++) {
      const a = ang + k * 0.24 + (rand() - 0.5) * 0.14;
      const l = len * (0.68 + rand() * 0.45);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      ctx.stroke();
    }
  };

  for (const pass of [
    { scale: 1.15, colors: ['#132414', '#182e18', '#1d361b'], w: 4.5 },
    { scale: 0.95, colors: ['#1f3d1d', '#284a22', '#2f5626'], w: 3.4 },
    { scale: 0.72, colors: ['#3c682c', '#4a7a34', '#5c8a3d'], w: 2.3 },
  ]) {
    for (const tw of twigs) {
      const steps = 8;
      for (let s = 1; s <= steps; s++) {
        const u = s / steps;
        const inv = 1 - u;
        const px = inv * inv * tw.x0 + 2 * inv * u * tw.mx + u * u * tw.x1;
        const py = inv * inv * tw.y0 + 2 * inv * u * tw.my + u * u * tw.y1;
        const dirAng = Math.atan2(tw.y1 - tw.y0, tw.x1 - tw.x0);
        const col = pass.colors[Math.floor(rand() * pass.colors.length)];
        const len = (26 + (1 - tw.t * 0.55) * 26) * pass.scale;
        drawNeedleFan(px, py, dirAng, len, col, pass.w);
      }
    }
    // Crown tip needles
    for (let k = 0; k < 28; k++) {
      const py = 36 + rand() * 140;
      const px = 256 + (rand() - 0.5) * (py * 0.85);
      const col = pass.colors[Math.floor(rand() * pass.colors.length)];
      drawNeedleFan(px, py, -Math.PI / 2 + (rand() - 0.5) * 1.1, 24 * pass.scale, col, pass.w);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/**
 * Procedural 512x512 full Japanese Cedar tree sprite billboard for distant mountain forests.
 */
function createDistantCedarSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);
  const rand = seededRand(8821);

  // Trunk
  ctx.fillStyle = '#332217';
  ctx.fillRect(118, 120, 20, 390);

  // Organic drooping bough tiers from bottom to feathered spire top
  for (let i = 0; i < 34; i++) {
    const t = i / 33; // 0 = bottom, 1 = tip
    const y = 438 - t * 405;
    const halfW = (1 - Math.pow(t, 0.92)) * 96 + 10;
    const clusters = Math.max(3, Math.round(halfW / 12));
    for (let k = 0; k < clusters; k++) {
      const frac = clusters === 1 ? 0 : (k / (clusters - 1)) * 2 - 1;
      const x = 128 + frac * halfW + (rand() - 0.5) * 14;
      const droop = Math.abs(frac) * 18 * (1 - t * 0.6);
      const r = (15 + rand() * 14) * (1 - t * 0.45);
      const shade = 24 + Math.round(t * 28 + (1 - Math.abs(frac)) * 12 + rand() * 14);
      ctx.fillStyle = `rgb(${Math.round(shade * 0.68)}, ${Math.round(shade * 1.15)}, ${Math.round(shade * 0.58)})`;
      ctx.beginPath();
      ctx.ellipse(x, y + droop, r * 1.35, r * 0.72, frac * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Procedural 256x256 fibrous Japanese Cedar bark texture.
 */
function createCedarBarkTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const rand = seededRand(3119);
  ctx.fillStyle = '#3b291d';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 240; i++) {
    const x = rand() * 256;
    const w = 1.5 + rand() * 5;
    const lum = 36 + Math.round(rand() * 44);
    ctx.fillStyle = `rgb(${lum + 18}, ${lum + 4}, ${lum - 8})`;
    ctx.fillRect(x, 0, w, 256);
  }
  // Subtle green moss patches near trunk base
  for (let i = 0; i < 45; i++) {
    const x = rand() * 256;
    const y = 175 + rand() * 81;
    ctx.fillStyle = `rgba(48, 76, 36, ${0.18 + rand() * 0.25})`;
    ctx.beginPath();
    ctx.ellipse(x, y, 6 + rand() * 14, 12 + rand() * 20, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 3);
  return tex;
}

/**
 * Procedural 256x256 alpha-cutout roadside tall grass, Japanese ferns & weeds texture.
 */
function createGrassFernTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);
  const rand = seededRand(7741);

  // Tall grass blades arching organically
  for (let i = 0; i < 72; i++) {
    const bx = 26 + rand() * 204;
    const h = 85 + rand() * 148;
    const bend = (rand() - 0.5) * 85;
    const hue = 84 + rand() * 34;
    const sat = 30 + rand() * 24;
    const lit = 18 + rand() * 26;
    ctx.strokeStyle = `hsl(${hue}, ${sat}%, ${lit}%)`;
    ctx.lineWidth = 2.2 + rand() * 3.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, 254);
    ctx.quadraticCurveTo(bx + bend * 0.45, 254 - h * 0.55, bx + bend, 254 - h);
    ctx.stroke();
  }
  // Golden dry autumn susuki tips
  for (let i = 0; i < 14; i++) {
    const bx = 42 + rand() * 172;
    const h = 150 + rand() * 88;
    const bend = (rand() - 0.5) * 65;
    ctx.strokeStyle = '#9c8b53';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(bx, 254);
    ctx.quadraticCurveTo(bx + bend * 0.4, 254 - h * 0.6, bx + bend, 254 - h);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getFoliageAssets() {
  if (cachedFoliageAssets) return cachedFoliageAssets;

  const boughTex = createCedarBoughTexture();
  const spriteTex = createDistantCedarSpriteTexture();
  const barkTex = createCedarBarkTexture();
  const grassTex = createGrassFernTexture();

  // Build reusable merged branching Cedar Crown Geometry (18 angled organic bough cards with baked vertex AO)
  const boughGeos = [];
  const rand = seededRand(12345);
  const tiers = [
    { y: 2.3, count: 5, radius: 1.55, w: 2.45, h: 2.55, tilt: 1.12, ao: 0.62 },
    { y: 3.7, count: 5, radius: 1.30, w: 2.15, h: 2.35, tilt: 1.05, ao: 0.74 },
    { y: 5.1, count: 4, radius: 0.98, w: 1.80, h: 2.10, tilt: 0.96, ao: 0.86 },
    { y: 6.4, count: 4, radius: 0.64, w: 1.40, h: 1.85, tilt: 0.84, ao: 0.95 },
  ];

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const eul = new THREE.Euler();
  const pos = new THREE.Vector3();
  const scl = new THREE.Vector3(1, 1, 1);

  for (let ti = 0; ti < tiers.length; ti++) {
    const tier = tiers[ti];
    for (let k = 0; k < tier.count; k++) {
      const ang = (k / tier.count) * Math.PI * 2 + ti * 0.78 + (rand() - 0.5) * 0.28;
      const g = new THREE.PlaneGeometry(tier.w, tier.h, 2, 2);
      // Gently arch the bough card downward like real heavy cedar branches
      const p = g.attributes.position;
      const cols = new Float32Array(p.count * 3);
      for (let vi = 0; vi < p.count; vi++) {
        const vx = p.getX(vi);
        const vy = p.getY(vi);
        const edgeArch = -Math.pow(vx / (tier.w * 0.5), 2) * 0.22 - Math.max(0, vy) * 0.14;
        p.setZ(vi, edgeArch);
        // Baked AO: darker near trunk base, brighter at outer/upper needle tips
        const tipLift = (vy / tier.h + 0.5) * 0.24;
        const shade = Math.min(1.08, tier.ao + tipLift);
        cols[vi * 3] = shade;
        cols[vi * 3 + 1] = shade;
        cols[vi * 3 + 2] = shade;
      }
      g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      g.computeVertexNormals();

      pos.set(Math.sin(ang) * tier.radius * 0.52, tier.y + (rand() - 0.5) * 0.22, Math.cos(ang) * tier.radius * 0.52);
      eul.set(tier.tilt + (rand() - 0.5) * 0.12, ang, (rand() - 0.5) * 0.18, 'YXZ');
      q.setFromEuler(eul);
      m4.compose(pos, q, scl);
      g.applyMatrix4(m4);
      boughGeos.push(g);
    }
  }

  // Crossed vertical spire leader cards at the very top of the cedar
  for (let s = 0; s < 2; s++) {
    const spire = new THREE.PlaneGeometry(1.55, 2.55, 1, 1);
    const p = spire.attributes.position;
    const cols = new Float32Array(p.count * 3);
    for (let vi = 0; vi < p.count; vi++) {
      cols[vi * 3] = 0.96;
      cols[vi * 3 + 1] = 1.0;
      cols[vi * 3 + 2] = 0.94;
    }
    spire.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    spire.rotateY(s * Math.PI * 0.5 + 0.4);
    spire.translate(0, 7.65, 0);
    boughGeos.push(spire);
  }

  const crownGeo = mergeGeometries(boughGeos, false);
  for (const g of boughGeos) g.dispose();

  // Tapered flared cedar trunk
  const trunkGeo = new THREE.CylinderGeometry(0.08, 0.34, 7.6, 9, 4);
  const tp = trunkGeo.attributes.position;
  for (let i = 0; i < tp.count; i++) {
    const y = tp.getY(i);
    if (y < -2.6) {
      // Natural root flare near ground
      const flare = 1 + ((-2.6 - y) / 1.2) * 0.42;
      tp.setX(i, tp.getX(i) * flare);
      tp.setZ(i, tp.getZ(i) * flare);
    }
  }
  trunkGeo.translate(0, 3.65, 0);
  trunkGeo.computeVertexNormals();

  // Crossed billboard sprite geometry for distant mountain forest trees
  const sp1 = new THREE.PlaneGeometry(4.4, 8.8);
  sp1.translate(0, 4.2, 0);
  const sp2 = new THREE.PlaneGeometry(4.4, 8.8);
  sp2.rotateY(Math.PI * 0.5);
  sp2.translate(0, 4.2, 0);
  const spriteGeo = mergeGeometries([sp1, sp2], false);
  sp1.dispose();
  sp2.dispose();

  // Crossed roadside grass/fern clump geometry (3 intersecting blades cards)
  const gParts = [];
  for (let k = 0; k < 3; k++) {
    const gp = new THREE.PlaneGeometry(1.15, 0.92);
    gp.rotateY((k * Math.PI) / 3);
    gp.translate(0, 0.42, 0);
    gParts.push(gp);
  }
  const grassGeo = mergeGeometries(gParts, false);
  for (const g of gParts) g.dispose();

  cachedFoliageAssets = {
    boughTex,
    spriteTex,
    barkTex,
    grassTex,
    crownGeo,
    trunkGeo,
    spriteGeo,
    grassGeo,
  };
  return cachedFoliageAssets;
}

/**
 * Computes continuous 3D terrain height around the road for all 4 biomes:
 *  - mountain_pass: steep forested embankments & alpine ridges
 *  - plains       : gentle rolling open grassland (fully drivable off-road!)
 *  - desert       : sweeping golden sand dunes (fully drivable off-road!)
 *  - ruined_city  : flat cracked urban concrete plateau
 */
export function sampleValleyTerrainY(x, z, roadHalfWidth, getCenterX, getRoadY, stageLength, flatZones = null, biome = 'mountain_pass') {
  const cx = getCenterX(z);
  const roadY = getRoadY(z);
  const distFromEdge = Math.abs(x - cx) - (roadHalfWidth + 1.4);

  // Smooth clearing blend for buildings, branch roads, and parking lots
  let clearFactor = 1.0;
  if (flatZones) {
    for (const fz of flatZones) {
      const d = Math.hypot(x - fz.x, z - fz.z);
      if (d < fz.radius) return (fz.y !== undefined ? fz.y : roadY) - 0.14;
      if (d < fz.radius + 9) {
        const t = (d - fz.radius) / 9;
        clearFactor = Math.min(clearFactor, t * t * (3 - 2 * t));
      }
    }
  }

  // Beyond goal horizon: rising backdrop
  const beyondGoal = Math.max(0, -z - (stageLength + 25));
  const horizonScale = biome === 'plains' ? 5.5 : biome === 'desert' ? 8.5 : biome === 'ruined_city' ? 4.0 : 14.0;
  const horizonClimb = beyondGoal > 0 ? Math.pow(beyondGoal / 32, 1.35) * horizonScale * (0.7 + 0.4 * Math.abs(fbm2(x * 0.7, z * 0.7))) : 0;

  if (distFromEdge <= 0) {
    return roadY - 0.14 + horizonClimb * 0.25;
  }

  const bank = Math.min(1, distFromEdge / 14);
  const bankSmooth = bank * bank * (3 - 2 * bank);

  if (biome === 'plains') {
    // Open drivable rolling meadow! Gentle hills up to ~2.2m, distant ridge only far out (>78m)
    const gentleRoll = fbm2(x * 0.65, z * 0.65) * 1.45;
    const farRim = Math.pow(Math.max(0, distFromEdge - 78) / 34, 1.35) * 9.0;
    return roadY - 0.14 + (bankSmooth * gentleRoll + farRim) * clearFactor + horizonClimb;
  }

  if (biome === 'desert') {
    // Sweeping sand dunes (drivable in 4WD!), distant mesa rim > 82m
    const duneWave = Math.sin(x * 0.045 + z * 0.032) * 1.35 + fbm2(x * 0.55, z * 0.55) * 1.25;
    const farMesa = Math.pow(Math.max(0, distFromEdge - 82) / 30, 1.4) * 12.0;
    return roadY - 0.14 + (bankSmooth * duneWave + farMesa) * clearFactor + horizonClimb;
  }

  if (biome === 'ruined_city') {
    // Flat urban concrete lots with subtle rubble undulations
    const rubble = fbm2(x * 1.1, z * 1.1) * 0.35;
    return roadY - 0.14 + bankSmooth * rubble * clearFactor + horizonClimb * 0.4;
  }

  // Default: mountain_pass — dramatic forested embankments & valley walls
  const sideAsym = x > cx ? 1.12 : 0.92;
  const rollingHills = (fbm2(x, z) * 0.5 + 0.5) * (5.5 + distFromEdge * 0.36) * sideAsym;
  const ridgeWall = Math.pow(Math.max(0, distFromEdge - 14) / 26, 1.42) * 13.5 * (0.65 + 0.45 * (fbm2(x * 0.45, z * 0.45) * 0.5 + 0.5));
  return roadY - 0.14 + (bankSmooth * rollingHills + ridgeWall) * clearFactor + horizonClimb;
}

/**
 * Builds continuous 3D sculpted PBR terrain with biome-specific vertex shading
 * (Mountain forest / Open Plains / Golden Desert Dunes / Cracked Ruined City).
 */
export function buildSculptedValleyTerrain(stageLength, roadHalfWidth, getCenterX, getRoadY, groundTex, flatZones = null, biome = 'mountain_pass') {
  const width = biome === 'plains' || biome === 'desert' ? 280 : 240;
  const len = stageLength + 220;
  const segX = 64;
  const segZ = Math.min(200, Math.max(96, Math.round(len / 6)));

  const geo = new THREE.PlaneGeometry(width, len, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const zOffset = -stageLength * 0.5 - 35;

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i) + zOffset;
    const y = sampleValleyTerrainY(x, z, roadHalfWidth, getCenterX, getRoadY, stageLength, flatZones, biome);
    pos.setXYZ(i, x, y, z);

    const cx = getCenterX(z);
    const dist = Math.max(0, Math.abs(x - cx) - roadHalfWidth);
    const elevRel = y - getRoadY(z);
    const n = fbm2(x * 1.4, z * 1.4) * 0.5 + 0.5;

    if (biome === 'desert') {
      // Warm golden ochre sand dunes & sun-baked clay
      tmpColor.setHSL(0.09 + n * 0.03, 0.52 - n * 0.10, 0.46 + n * 0.14);
    } else if (biome === 'plains') {
      // Sunlit golden-green overgrown savanna & wild meadows
      tmpColor.setHSL(0.20 + n * 0.07, 0.36, 0.33 + n * 0.12);
    } else if (biome === 'ruined_city') {
      // Weathered grey-olive cracked concrete slabs with moss patches
      tmpColor.setHSL(0.24, 0.08 + n * 0.08, 0.28 + n * 0.10);
    } else if (elevRel > 18) {
      // Distant rocky forested mountain peaks
      tmpColor.setHSL(0.32 - n * 0.06, 0.22, 0.24 + n * 0.08);
    } else if (dist > 14 && n > 0.64) {
      // Exposed weathered slate-rock cut
      tmpColor.setHSL(0.08, 0.08, 0.30 + n * 0.09);
    } else {
      // Rich mossy Japanese mountainside forest floor
      tmpColor.setHSL(0.27 - n * 0.04, 0.34, 0.27 + n * 0.11);
    }
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const pbr = getPbrMaterialSuite();
  const gTex = groundTex.clone();
  gTex.needsUpdate = true;
  gTex.repeat.set(42, Math.ceil(len / 5));

  const mat = new THREE.MeshStandardMaterial({
    map: biome === 'desert' ? null : gTex,
    normalMap: pbr.terrainNormal,
    normalScale: new THREE.Vector2(biome === 'desert' ? 0.9 : 1.5, biome === 'desert' ? 0.9 : 1.5),
    vertexColors: true,
    roughness: biome === 'desert' ? 0.96 : 0.94,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds realistic instanced Japanese Cedar forest (foreground/midground branching trees)
 * + distant lightweight forest sprites on the upper mountain slopes (3 draw calls total!).
 */
export function buildRealisticCedarForest(stageLength, roadHalfWidth, getCenterX, getRoadY, density = 1.0, flatZones = null) {
  const group = new THREE.Group();
  const assets = getFoliageAssets();
  const rand = seededRand(Math.round(stageLength * 13 + density * 97));

  const nearCount = Math.round(170 * density);
  const farSpriteCount = Math.round(340 * density);

  const trunkMat = new THREE.MeshStandardMaterial({
    map: assets.barkTex,
    roughness: 0.94,
    metalness: 0.02,
  });
  const crownMat = new THREE.MeshStandardMaterial({
    map: assets.boughTex,
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    vertexColors: true,
    roughness: 0.84,
    metalness: 0.02,
  });
  const spriteMat = new THREE.MeshStandardMaterial({
    map: assets.spriteTex,
    alphaTest: 0.40,
    side: THREE.DoubleSide,
    roughness: 0.90,
    metalness: 0.0,
  });

  const trunks = new THREE.InstancedMesh(assets.trunkGeo, trunkMat, nearCount);
  const crowns = new THREE.InstancedMesh(assets.crownGeo, crownMat, nearCount);
  const sprites = new THREE.InstancedMesh(assets.spriteGeo, spriteMat, farSpriteCount);

  trunks.castShadow = true;
  trunks.receiveShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // 1. Foreground & Midground realistic branching Japanese Cedars
  for (let i = 0; i < nearCount; i++) {
    const frac = i / nearCount;
    const z = 14 - frac * (stageLength + 42) + (rand() - 0.5) * 6.5;
    const cx = getCenterX(z);
    const side = i % 2 === 0 ? 1 : -1;
    let offset = roadHalfWidth + 4.4 + Math.pow(rand(), 0.78) * 24.0;
    let x = cx + side * offset;
    if (flatZones) {
      for (const fz of flatZones) {
        if (Math.hypot(x - fz.x, z - fz.z) < fz.radius + 3) {
          x = cx - side * (roadHalfWidth + 6.5 + rand() * 14);
        }
      }
    }
    const y = sampleValleyTerrainY(x, z, roadHalfWidth, getCenterX, getRoadY, stageLength, flatZones) - 0.25;
    const scale = 0.85 + rand() * 0.75;
    const leanX = (rand() - 0.5) * 0.08;
    const leanZ = (rand() - 0.5) * 0.08;

    dummy.position.set(x, y, z);
    dummy.rotation.set(leanX, rand() * Math.PI * 2, leanZ);
    dummy.scale.set(scale, scale * (0.9 + rand() * 0.35), scale);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);

    // Subtle natural forest tint variation (rich sugi green -> warm sun-kissed cedar)
    col.setHSL(0.28 - rand() * 0.06, 0.24 + rand() * 0.14, 0.76 + rand() * 0.24);
    crowns.setColorAt(i, col);
  }

  // 2. Distant mountain slope billboard sprites (ultra-lightweight vast forest coverage!)
  for (let i = 0; i < farSpriteCount; i++) {
    const frac = i / farSpriteCount;
    const isHorizon = i >= farSpriteCount * 0.82;
    const z = isHorizon
      ? -stageLength - 18 - rand() * 88
      : 20 - frac * (stageLength + 60) + (rand() - 0.5) * 8;
    const cx = getCenterX(Math.max(-stageLength, Math.min(0, z)));
    const side = i % 2 === 0 ? 1 : -1;
    const x = isHorizon
      ? (rand() - 0.5) * 160
      : cx + side * (roadHalfWidth + 27 + rand() * 68);
    const y = sampleValleyTerrainY(x, z, roadHalfWidth, getCenterX, getRoadY, stageLength) - 0.4;
    const scale = 1.1 + rand() * 1.1;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rand() * Math.PI, 0);
    dummy.scale.set(scale, scale * (0.95 + rand() * 0.35), scale);
    dummy.updateMatrix();
    sprites.setMatrixAt(i, dummy.matrix);

    col.setHSL(0.32 - rand() * 0.05, 0.20, 0.65 + rand() * 0.25);
    sprites.setColorAt(i, col);
  }

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  sprites.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  if (sprites.instanceColor) sprites.instanceColor.needsUpdate = true;

  group.add(trunks, crowns, sprites);
  return group;
}

/**
 * Instanced roadside tall grass, Japanese ferns & weeds hugging both shoulders & embankments.
 */
export function buildRoadsideGrassAndFerns(stageLength, roadHalfWidth, getCenterX, getRoadY, density = 1.0) {
  const assets = getFoliageAssets();
  const count = Math.round(620 * density);
  const rand = seededRand(Math.round(stageLength * 29 + 77));

  const mat = new THREE.MeshStandardMaterial({
    map: assets.grassTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.88,
    metalness: 0.0,
  });

  const mesh = new THREE.InstancedMesh(assets.grassGeo, mat, count);
  mesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const z = 8 - (i / count) * (stageLength + 18) + (rand() - 0.5) * 3.5;
    const cx = getCenterX(z);
    const side = i % 2 === 0 ? 1 : -1;
    // Grow tightly along road edges, guardrail bases, and lower embankments
    const offset = roadHalfWidth - 0.25 + Math.pow(rand(), 1.5) * 6.5;
    const x = cx + side * offset;
    const y = sampleValleyTerrainY(x, z, roadHalfWidth, getCenterX, getRoadY, stageLength) - 0.02;
    const s = 0.65 + rand() * 0.85;

    dummy.position.set(x, y, z);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    dummy.scale.set(s, s * (0.75 + rand() * 0.5), s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    col.setHSL(0.24 - rand() * 0.05, 0.32, 0.72 + rand() * 0.28);
    mesh.setColorAt(i, col);
  }

  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}

/**
 * Builds realistic sagging overhead power lines connecting roadside utility poles.
 */
export function buildPowerLineNetwork(poleAnchors) {
  const group = new THREE.Group();
  if (!poleAnchors || poleAnchors.length < 2) return group;

  const wireMat = new THREE.LineBasicMaterial({ color: '#1b1f24', transparent: true, opacity: 0.78 });

  // Group poles by side so wires run continuously along left & right lines
  const bySide = { left: [], right: [] };
  for (const p of poleAnchors) {
    (p.side < 0 ? bySide.left : bySide.right).push(p);
  }

  for (const list of [bySide.left, bySide.right]) {
    list.sort((a, b) => b.z - a.z);
    for (let i = 0; i < list.length - 1; i++) {
      const a = list[i];
      const b = list[i + 1];
      if (Math.abs(a.z - b.z) > 95) continue;

      for (const wireOffsetX of [-0.45, 0.0, 0.45]) {
        const pts = [];
        const segs = 10;
        const p0 = new THREE.Vector3(a.x + wireOffsetX, a.y + 6.4, a.z);
        const p1 = new THREE.Vector3(b.x + wireOffsetX, b.y + 6.4, b.z);
        for (let s = 0; s <= segs; s++) {
          const t = s / segs;
          const pt = new THREE.Vector3().lerpVectors(p0, p1, t);
          // Natural catenary droop
          pt.y -= Math.sin(t * Math.PI) * 1.15;
          pts.push(pt);
        }
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        group.add(new THREE.Line(geo, wireMat));
      }
    }
  }
  return group;
}

/**
 * Desert biome props: saguaro-style desert cacti, red-sandstone outcrops & weathered wrecks.
 */
export function buildDesertScenery(stageLength, roadHalfWidth, getCenterX, getRoadY, flatZones = null) {
  const group = new THREE.Group();
  const rand = seededRand(Math.round(stageLength * 19 + 551));
  const cactusMat = new THREE.MeshStandardMaterial({ color: '#3b6b3a', roughness: 0.88, metalness: 0.02 });
  const rockMat = new THREE.MeshStandardMaterial({ color: '#a8754c', roughness: 0.94, metalness: 0.03 });
  const rustMat = new THREE.MeshStandardMaterial({ color: '#7c3f26', roughness: 0.82, metalness: 0.35 });

  const count = 95;
  for (let i = 0; i < count; i++) {
    const z = -15 - rand() * (stageLength + 20);
    const cx = getCenterX(z);
    const side = i % 2 === 0 ? 1 : -1;
    const x = cx + side * (roadHalfWidth + 10 + rand() * 64);
    if (flatZones && flatZones.some((fz) => Math.hypot(x - fz.x, z - fz.z) < fz.radius + 4)) continue;
    const y = sampleValleyTerrainY(x, z, roadHalfWidth, getCenterX, getRoadY, stageLength, flatZones, 'desert');

    if (i % 4 === 0) {
      // Red sandstone desert outcrop
      const r = 1.4 + rand() * 2.8;
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), rockMat);
      m.position.set(x, y + r * 0.45, z);
      m.scale.set(1.4, 0.72, 1.1);
      m.rotation.y = rand() * Math.PI;
      group.add(m);
    } else if (i % 9 === 0) {
      // Rusted desert car husk
      const husk = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.95, 3.6), rustMat);
      husk.position.set(x, y + 0.42, z);
      husk.rotation.set(0.08, rand() * Math.PI, -0.14);
      group.add(husk);
    } else {
      // Tall branched desert cactus
      const cG = new THREE.Group();
      const h = 1.8 + rand() * 1.9;
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, h, 7), cactusMat);
      trunk.position.y = h * 0.5;
      cG.add(trunk);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, h * 0.42, 6), cactusMat);
      arm.position.set(0.32, h * 0.58, 0);
      arm.rotation.z = -0.35;
      cG.add(arm);
      cG.position.set(x, y, z);
      cG.rotation.y = rand() * Math.PI * 2;
      group.add(cG);
    }
  }
  return group;
}

/**
 * Ruined City biome backdrop: weathered abandoned Japanese concrete apartment shells flanking the avenue.
 */
export function buildRuinedCityBlocks(stageLength, roadHalfWidth, getCenterX, getRoadY, flatZones = null) {
  const group = new THREE.Group();
  const rand = seededRand(Math.round(stageLength * 31 + 919));
  const concMat1 = new THREE.MeshStandardMaterial({ color: '#5c6470', roughness: 0.92, metalness: 0.05 });
  const concMat2 = new THREE.MeshStandardMaterial({ color: '#71717a', roughness: 0.90, metalness: 0.06 });
  const winMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.6, metalness: 0.2 });

  for (let z = -30; z >= -stageLength + 20; z -= 28) {
    const cx = getCenterX(z);
    for (const side of [-1, 1]) {
      const dist = roadHalfWidth + 16 + rand() * 16;
      const x = cx + side * dist;
      if (flatZones && flatZones.some((fz) => Math.hypot(x - fz.x, z - fz.z) < fz.radius + 9)) continue;
      const y = sampleValleyTerrainY(x, z, roadHalfWidth, getCenterX, getRoadY, stageLength, flatZones, 'ruined_city');
      const bw = 9 + rand() * 7;
      const bd = 10 + rand() * 8;
      const bh = 8 + rand() * 16;
      const bldg = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), rand() < 0.5 ? concMat1 : concMat2);
      bldg.position.set(x, y + bh * 0.5, z);
      bldg.castShadow = true;
      bldg.receiveShadow = true;
      group.add(bldg);

      // Dark broken window bands facing the road
      const winBand = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.14, bh * 0.68, bd * 0.72), winMat);
      winBand.position.set(x, y + bh * 0.52, z);
      group.add(winBand);
    }
  }
  return group;
}
