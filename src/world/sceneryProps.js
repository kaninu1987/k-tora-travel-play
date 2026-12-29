import * as THREE from 'three';

/**
 * Generates crisp Japanese road signs using CanvasTexture.
 */
export function createRoadSign(type) {
  const group = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#8a949e', roughness: 0.65, metalness: 0.55 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.7, 8), poleMat);
  pole.position.y = 1.35;
  pole.castShadow = true;
  group.add(pole);

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  let w = 0.85;
  let h = 0.85;

  if (type === 'STOP') {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.moveTo(18, 22);
    ctx.lineTo(238, 22);
    ctx.lineTo(128, 236);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#f8fafc';
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('止まれ', 128, 108);
    ctx.font = 'bold 24px monospace';
    ctx.fillText('STOP', 128, 148);
  } else if (type === 'HILL') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(128, 12);
    ctx.lineTo(244, 128);
    ctx.lineTo(128, 244);
    ctx.lineTo(12, 128);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#111827';
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.moveTo(64, 165);
    ctx.lineTo(192, 165);
    ctx.lineTo(192, 105);
    ctx.closePath();
    ctx.fill();
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('10%', 118, 118);
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('坂道発進', 128, 202);
  } else if (type === 'SCURVE') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(128, 12);
    ctx.lineTo(244, 128);
    ctx.lineTo(128, 244);
    ctx.lineTo(12, 128);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#111827';
    ctx.stroke();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(106, 185);
    ctx.bezierCurveTo(106, 130, 152, 130, 152, 74);
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('S字徐行', 128, 214);
  } else if (type === 'MUD' || type === 'FLOOD') {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(128, 12);
    ctx.lineTo(244, 128);
    ctx.lineTo(128, 244);
    ctx.lineTo(12, 128);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.strokeStyle = '#111827';
    ctx.stroke();
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(type === 'MUD' ? '泥濘注意' : '冠水注意', 128, 118);
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(type === 'MUD' ? '4WD・低速' : '青側浅瀬', 128, 158);
  } else {
    // Highway destination green board (シンヨコハマ / 卒業検定)
    w = 1.65;
    h = 0.85;
    canvas.width = 384;
    canvas.height = 192;
    ctx.fillStyle = type === 'GRAD' ? '#1d4ed8' : '#15803d';
    ctx.fillRect(0, 0, 384, 192);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 368, 176);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(type === 'GRAD' ? '卒業検定ゲート' : 'シンヨコハマ ↑', 192, 86);
    ctx.font = 'bold 22px monospace';
    ctx.fillText(type === 'GRAD' ? 'GRADUATION GATE' : 'SHIN-YOKOHAMA', 192, 136);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.35, metalness: 0.15, side: THREE.DoubleSide })
  );
  board.position.set(0, 2.35, 0.06);
  group.add(board);
  return group;
}

/**
 * Multi-layered distant Japanese mountain range silhouettes with organic ridge contours.
 */
export function buildMountainBackdrop(stageLength) {
  const group = new THREE.Group();
  const matFar = new THREE.MeshStandardMaterial({ color: '#394c63', roughness: 0.94, metalness: 0.02 });
  const matMid = new THREE.MeshStandardMaterial({ color: '#2b3e36', roughness: 0.92, metalness: 0.02 });

  const makeRidgePeak = (radius, height, seed) => {
    const geo = new THREE.ConeGeometry(radius, height, 14, 5);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const hNorm = (y + height * 0.5) / height;
      const ridge = 1 + Math.sin(Math.atan2(z, x) * 3 + seed) * 0.22 * (1 - hNorm * 0.65);
      const jitter = Math.cos(x * 0.12 + z * 0.14 + seed) * radius * 0.06 * (1 - hNorm);
      pos.setXYZ(i, x * ridge + jitter, y, z * ridge - jitter * 0.6);
    }
    geo.computeVertexNormals();
    return geo;
  };

  const count = 28;
  for (let i = 0; i < count; i++) {
    const z = 40 - (i / (count - 1)) * (stageLength + 160);
    for (const side of [-1, 1]) {
      const distX = 76 + ((i * 19) % 48);
      const radius = 32 + ((i * 13) % 30);
      const height = 26 + ((i * 23) % 38);
      const peak = new THREE.Mesh(makeRidgePeak(radius, height, i * 1.7 + side), i % 2 === 0 ? matFar : matMid);
      peak.position.set(side * distX, height * 0.42 - 2, z);
      peak.rotation.y = i * 0.9;
      group.add(peak);
    }
  }

  // Horizon peaks ahead of the goal
  const aheadPeak = new THREE.Mesh(makeRidgePeak(92, 68, 4.2), matFar);
  aheadPeak.position.set(-18, 28, -stageLength - 140);
  group.add(aheadPeak);

  const aheadPeak2 = new THREE.Mesh(makeRidgePeak(76, 52, 8.5), matMid);
  aheadPeak2.position.set(55, 21, -stageLength - 118);
  group.add(aheadPeak2);

  return group;
}

/**
 * Continuous corrugated Japanese metal guardrails along a z-interval.
 */
export function buildGuardrailStrip(zStart, zEnd, step, offsetX, getCenterX, getY) {
  const group = new THREE.Group();
  const beamMat = new THREE.MeshStandardMaterial({ color: '#c4ccd4', roughness: 0.38, metalness: 0.68, envMapIntensity: 1.4 });
  const postMat = new THREE.MeshStandardMaterial({ color: '#6b7480', roughness: 0.55, metalness: 0.55 });
  const reflMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 1.35,
    roughness: 0.2,
  });

  const len = Math.abs(zEnd - zStart);
  for (let d = 0; d < len; d += step) {
    const z0 = zStart - d;
    const z1 = Math.max(zEnd, z0 - step);
    const x0 = getCenterX(z0) + offsetX;
    const x1 = getCenterX(z1) + offsetX;
    const y0 = getY(z0);
    const y1 = getY(z1);

    const dx = x1 - x0;
    const dy = y1 - y0;
    const dz = z1 - z0;
    const segLen = Math.hypot(dx, dy, dz);
    if (segLen < 0.2) continue;

    // Post at z0
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.78, 0.11), postMat);
    post.position.set(x0, y0 + 0.39, z0);
    group.add(post);

    // Reflector on every 2nd post (catches bloom!)
    if (Math.round(d / step) % 2 === 0) {
      const refl = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.085), reflMat);
      refl.position.set(x0, y0 + 0.82, z0);
      group.add(refl);
    }

    // Horizontal beam
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.24, segLen + 0.06), beamMat);
    beam.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5 + 0.56, (z0 + z1) * 0.5);
    beam.rotation.order = 'YXZ';
    beam.rotation.y = Math.atan2(-dx, -dz);
    beam.rotation.x = Math.atan2(dy, Math.hypot(dx, dz));
    group.add(beam);
  }
  return group;
}

/**
 * Multi-tier InstancedMesh Japanese cedar/cypress forest (4 draw calls for 240+ lush layered trees).
 */
export function buildInstancedFoliage(stageLength, getCenterX, getY, density = 1.0) {
  const group = new THREE.Group();
  const count = Math.round(180 * density);

  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.34, 2.8, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#473324', roughness: 0.94 });

  const tier1Geo = new THREE.ConeGeometry(2.25, 3.0, 9);
  const tier2Geo = new THREE.ConeGeometry(1.75, 2.9, 9);
  const tier3Geo = new THREE.ConeGeometry(1.15, 2.7, 9);
  const crownMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.86, metalness: 0.02 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const tier1 = new THREE.InstancedMesh(tier1Geo, crownMat, count);
  const tier2 = new THREE.InstancedMesh(tier2Geo, crownMat, count);
  const tier3 = new THREE.InstancedMesh(tier3Geo, crownMat, count);
  for (const m of [trunks, tier1, tier2, tier3]) {
    m.castShadow = true;
    m.receiveShadow = true;
  }

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const frac = i / count;
    const z = 12 - frac * (stageLength + 30) + ((i * 7.3) % 5) - 2.5;
    const cx = getCenterX(z);
    const side = i % 2 === 0 ? 1 : -1;
    const offset = 10.5 + ((i * 17.7) % 34);
    const x = cx + side * offset;
    const y = getY(z) - 0.15;
    const scale = 0.78 + ((i * 11.3) % 10) * 0.095;
    const lean = ((i % 7) - 3) * 0.02;

    dummy.position.set(x, y + 1.35 * scale, z);
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.set(lean, i * 1.1, lean * 0.7);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    const hMul = 0.94 + (i % 3) * 0.1;
    dummy.position.set(x, y + 3.0 * scale, z);
    dummy.scale.set(scale, scale * hMul, scale);
    dummy.updateMatrix();
    tier1.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + 4.7 * scale * hMul, z);
    dummy.rotation.y = i * 1.1 + 0.5;
    dummy.updateMatrix();
    tier2.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + 6.3 * scale * hMul, z);
    dummy.rotation.y = i * 1.1 + 1.1;
    dummy.updateMatrix();
    tier3.setMatrixAt(i, dummy.matrix);

    // Rich Japanese mountain cedar / moss / autumn pine variation
    const hueShift = (i % 5) * 0.018;
    const baseL = 0.16 + (i % 4) * 0.022;
    color.setHSL(0.31 - hueShift, 0.36, baseL);
    tier1.setColorAt(i, color);
    color.setHSL(0.30 - hueShift, 0.38, baseL + 0.03);
    tier2.setColorAt(i, color);
    color.setHSL(0.28 - hueShift, 0.40, baseL + 0.06);
    tier3.setColorAt(i, color);
  }

  for (const m of [trunks, tier1, tier2, tier3]) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }
  group.add(trunks, tier1, tier2, tier3);
  return group;
}

function createWeatheredConcreteTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#c5bfb4';
  ctx.fillRect(0, 0, 256, 256);
  // Concrete panel joints
  ctx.strokeStyle = 'rgba(70,66,60,0.32)';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  for (let x = 0; x < 256; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }
  // Rain grime streaks from top & moss near bottom
  for (let i = 0; i < 60; i++) {
    const x = (i * 37) % 256;
    const h = 40 + ((i * 53) % 140);
    const g = ctx.createLinearGradient(x, 0, x, h);
    g.addColorStop(0, 'rgba(55,52,46,0.22)');
    g.addColorStop(1, 'rgba(55,52,46,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 4 + (i % 5), h);
  }
  const baseGrad = ctx.createLinearGradient(0, 200, 0, 256);
  baseGrad.addColorStop(0, 'rgba(42,58,34,0)');
  baseGrad.addColorStop(1, 'rgba(42,58,34,0.42)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 200, 256, 56);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.5);
  return tex;
}

/**
 * Detailed Weathered Japanese Driving School Headquarters (教習所校舎).
 */
export function buildDrivingSchoolBuilding() {
  const g = new THREE.Group();
  const wallTex = createWeatheredConcreteTexture();
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88, metalness: 0.04 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.72, metalness: 0.25 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.35, metalness: 0.65 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#1e3548',
    roughness: 0.08,
    metalness: 0.2,
    clearcoat: 1.0,
    envMapIntensity: 1.9,
  });

  // Concrete foundation plinth
  const base = new THREE.Mesh(new THREE.BoxGeometry(14.8, 0.5, 9.2), trimMat);
  base.position.y = 0.25;
  base.receiveShadow = true;
  g.add(base);

  // Main 2-story concrete block
  const body = new THREE.Mesh(new THREE.BoxGeometry(14.2, 5.4, 8.6), wallMat);
  body.position.y = 3.2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Roof parapet & stairwell penthouse + AC units
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.42, 9.0), trimMat);
  roofSlab.position.y = 6.0;
  roofSlab.castShadow = true;
  g.add(roofSlab);

  const acMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.6, metalness: 0.3 });
  for (const ax of [-4.5, -3.1, 4.2]) {
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.65), acMat);
    ac.position.set(ax, 6.55, -1.8);
    ac.castShadow = true;
    g.add(ac);
  }

  // Framed multi-pane windows across 1st and 2nd floor
  for (let i = -2; i <= 2; i++) {
    for (const wy of [2.1, 4.35]) {
      if (wy < 3 && i === 0) continue; // ground center is entrance!
      const wx = i * 2.55;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.38, 0.14), frameMat);
      frame.position.set(wx, wy, 4.28);
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(1.70, 1.20), glassMat);
      pane.position.set(wx, wy, 4.36);
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.26, 0.04), frameMat);
      mullion.position.set(wx, wy, 4.37);
      const sill = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.09, 0.24), trimMat);
      sill.position.set(wx, wy - 0.72, 4.36);
      g.add(frame, pane, mullion, sill);
    }
  }

  // Entrance canopy awning + sliding glass doors
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 1.8), trimMat);
  awning.position.set(0, 3.05, 5.1);
  awning.castShadow = true;
  g.add(awning);
  for (const px of [-1.45, 1.45]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 8), frameMat);
    pillar.position.set(px, 1.75, 5.8);
    g.add(pillar);
  }
  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.25, 0.12), glassMat);
  doorGlass.position.set(0, 1.62, 4.30);
  g.add(doorGlass);

  // Rooftop signboard with steel support struts
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#16324f';
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 502, 102);
  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('終末自動車教習所', 256, 72);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(9.6, 2.1, 0.16),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45, metalness: 0.15 })
  );
  sign.position.set(0, 7.35, 3.85);
  sign.castShadow = true;
  g.add(sign);
  for (const sx of [-3.6, 0, 3.6]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.4, 0.12), trimMat);
    strut.position.set(sx, 6.45, 3.85);
    g.add(strut);
  }

  return g;
}

/**
 * Detailed Illuminated Roadside Japanese Vending Machine (自販機).
 */
export function buildVendingMachine() {
  const g = new THREE.Group();

  // Concrete base pad
  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.12, 1.05),
    new THREE.MeshStandardMaterial({ color: '#78716c', roughness: 0.94 })
  );
  pad.position.y = 0.06;
  pad.receiveShadow = true;
  g.add(pad);

  // Main red/white painted steel cabinet
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: '#b91c1c',
    roughness: 0.42,
    metalness: 0.25,
    clearcoat: 0.55,
  });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.96, 0.78), bodyMat);
  body.position.y = 1.10;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Detailed Canvas front showcase (drinks, cold/hot bars, coin panel, pickup slot)
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 440;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#a81919';
  ctx.fillRect(0, 0, 256, 440);
  // Illuminated white showcase window
  ctx.fillStyle = '#fffbeb';
  ctx.fillRect(16, 22, 224, 215);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 22, 224, 215);

  // 3 shelves of colorful Japanese drinks
  const drinkColors = ['#16a34a', '#2563eb', '#d97706', '#dc2626', '#78350f', '#0284c7', '#65a30d', '#f59e0b'];
  for (let row = 0; row < 3; row++) {
    const sy = 44 + row * 68;
    for (let col = 0; col < 7; col++) {
      ctx.fillStyle = drinkColors[(row * 7 + col) % drinkColors.length];
      ctx.fillRect(26 + col * 29, sy, 20, 36);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(29 + col * 29, sy + 6, 6, 20);
    }
    // Cold (blue) / Hot (red) temperature bar
    ctx.fillStyle = row === 2 ? '#ef4444' : '#0ea5e9';
    ctx.fillRect(22, sy + 42, 212, 12);
  }
  // Control panel + coin slot
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(168, 252, 68, 62);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(178, 262, 48, 16);
  // Pickup chute
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(24, 336, 208, 72);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 3;
  ctx.strokeRect(24, 336, 208, 72);

  const frontTex = new THREE.CanvasTexture(c);
  frontTex.colorSpace = THREE.SRGBColorSpace;
  const frontFace = new THREE.Mesh(
    new THREE.PlaneGeometry(1.10, 1.88),
    new THREE.MeshStandardMaterial({
      map: frontTex,
      emissive: '#fef3c7',
      emissiveMap: frontTex,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.15,
    })
  );
  frontFace.position.set(0, 1.10, 0.396);
  g.add(frontFace);

  // Weather canopy hood over top
  const hood = new THREE.Mesh(
    new THREE.BoxGeometry(1.26, 0.08, 0.94),
    new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.7, metalness: 0.4 })
  );
  hood.position.set(0, 2.11, 0.06);
  hood.rotation.x = 0.08;
  g.add(hood);

  return g;
}

/**
 * Builds a high-detail displaced mossy roadside rock boulder (replaces crude low-poly dodecahedron).
 */
export function buildWeatheredBoulder(radius = 1.0, seed = 1) {
  const geo = new THREE.IcosahedronGeometry(radius, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 3.1 + seed * 1.7) * Math.cos(z * 2.7 - seed) * 0.18;
    const n2 = Math.sin(y * 4.5 + x * 2.2 + seed * 3.1) * 0.10;
    const scale = 1.0 + n1 + n2;
    // Slightly flatten bottom so rocks sit firmly in earth
    const ySq = y < 0 ? y * 0.72 : y * 0.88;
    pos.setXYZ(i, x * scale, ySq * scale, z * scale);
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: seed % 2 === 0 ? '#5c5852' : '#50524c',
    roughness: 0.92,
    metalness: 0.04,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Adds commercial-grade interior details & working dual SpotLight headlights to the Kei Truck rig.
 */
export function augmentTruckCockpit(root) {
  const darkMat = new THREE.MeshStandardMaterial({ color: '#181e24', roughness: 0.65, metalness: 0.25 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.2, metalness: 0.85 });

  // Interior Rearview Mirror (top-center of windshield)
  const mirrorGroup = new THREE.Group();
  mirrorGroup.position.set(0.0, 1.67, -0.96);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 6), darkMat);
  stalk.position.y = 0.05;
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.068, 0.025), darkMat);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.052),
    new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.12, metalness: 0.9 })
  );
  glass.position.z = 0.014;
  mirrorGroup.add(stalk, housing, glass);
  root.add(mirrorGroup);

  // Driver Sun Visor
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.016, 0.14), darkMat);
  visor.position.set(0.30, 1.72, -0.94);
  visor.rotation.x = 0.18;
  root.add(visor);

  // Retro Cassette Deck on center dash
  const deck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.03), darkMat);
  deck.position.set(0.0, 1.02, -1.03);
  const deckLed = new THREE.Mesh(
    new THREE.PlaneGeometry(0.11, 0.022),
    new THREE.MeshBasicMaterial({ color: '#38bdf8' })
  );
  deckLed.position.set(-0.02, 1.025, -1.013);
  root.add(deck, deckLed);

  // Cute bobbing dashboard Daruma mascot (sways with G-forces!)
  const mascotPivot = new THREE.Group();
  mascotPivot.position.set(0.02, 1.15, -1.06);
  const darumaBody = new THREE.Mesh(
    new THREE.SphereGeometry(0.042, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 })
  );
  darumaBody.position.y = 0.042;
  const darumaFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.024, 10),
    new THREE.MeshBasicMaterial({ color: '#fef3c7' })
  );
  darumaFace.position.set(0, 0.048, 0.038);
  mascotPivot.add(darumaBody, darumaFace);
  root.add(mascotPivot);

  // Dual Working Headlights (SpotLights + Lens glow)
  const headlights = [];
  const lensMat = new THREE.MeshBasicMaterial({ color: '#fff7d6' });
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.13, 0.04), lensMat);
    lens.position.set(side * 0.54, 0.68, -1.56);
    root.add(lens);

    const spot = new THREE.SpotLight('#fff2cc', 22, 58, Math.PI * 0.24, 0.55, 1.35);
    spot.position.set(side * 0.54, 0.72, -1.58);
    const target = new THREE.Object3D();
    target.position.set(side * 0.35, 0.1, -18);
    root.add(spot, target);
    spot.target = target;
    spot.visible = false;
    headlights.push(spot);
  }

  return { mascotPivot, headlights, lensMat, chromeMat };
}

/**
 * Lightweight pooled 3D exhaust & tire-spin smoke particle system.
 */
export function createSmokeSystem(scene) {
  const poolSize = 48;
  const geo = new THREE.DodecahedronGeometry(0.18, 0);
  const puffs = [];

  for (let i = 0; i < poolSize; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#cbd5e1',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    puffs.push({
      mesh,
      mat,
      life: 0,
      maxLife: 1,
      vx: 0,
      vy: 0,
      vz: 0,
      baseScale: 1,
    });
  }

  let cursor = 0;
  const spawn = (x, y, z, colorHex, scale = 1, maxLife = 0.85, vy = 0.9) => {
    const p = puffs[cursor];
    cursor = (cursor + 1) % poolSize;
    p.mesh.position.set(x, y, z);
    p.mesh.scale.setScalar(scale * 0.6);
    p.mesh.visible = true;
    p.mat.color.set(colorHex);
    p.mat.opacity = 0.42;
    p.life = maxLife;
    p.maxLife = maxLife;
    p.baseScale = scale;
    p.vx = (Math.random() - 0.5) * 0.5;
    p.vy = vy + Math.random() * 0.4;
    p.vz = (Math.random() - 0.5) * 0.5;
  };

  const update = (dt) => {
    for (const p of puffs) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      const prog = 1 - p.life / p.maxLife;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      p.mesh.scale.setScalar(p.baseScale * (0.6 + prog * 2.2));
      p.mat.opacity = 0.42 * (1 - prog);
    }
  };

  return { spawn, update };
}
