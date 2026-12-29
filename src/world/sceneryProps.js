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
    new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.45, side: THREE.DoubleSide })
  );
  board.position.set(0, 2.35, 0.06);
  group.add(board);
  return group;
}

/**
 * Multi-layered distant Japanese mountain range silhouettes for atmospheric depth.
 */
export function buildMountainBackdrop(stageLength) {
  const group = new THREE.Group();
  const matFar = new THREE.MeshStandardMaterial({ color: '#3b4a5e', roughness: 0.96, flatShading: true });
  const matMid = new THREE.MeshStandardMaterial({ color: '#2f3e3b', roughness: 0.95, flatShading: true });

  const count = 28;
  for (let i = 0; i < count; i++) {
    const z = 40 - (i / (count - 1)) * (stageLength + 160);
    for (const side of [-1, 1]) {
      const distX = 72 + ((i * 19) % 45);
      const radius = 26 + ((i * 13) % 28);
      const height = 24 + ((i * 23) % 34);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 6),
        i % 2 === 0 ? matFar : matMid
      );
      cone.position.set(side * distX, height * 0.42 - 1, z);
      cone.rotation.y = i * 0.9;
      group.add(cone);
    }
  }

  // Horizon peak ahead of the goal
  const aheadPeak = new THREE.Mesh(new THREE.ConeGeometry(85, 62, 7), matFar);
  aheadPeak.position.set(-18, 28, -stageLength - 135);
  group.add(aheadPeak);

  const aheadPeak2 = new THREE.Mesh(new THREE.ConeGeometry(70, 48, 7), matMid);
  aheadPeak2.position.set(55, 21, -stageLength - 115);
  group.add(aheadPeak2);

  return group;
}

/**
 * Continuous corrugated Japanese metal guardrails along a z-interval.
 */
export function buildGuardrailStrip(zStart, zEnd, step, offsetX, getCenterX, getY) {
  const group = new THREE.Group();
  const beamMat = new THREE.MeshStandardMaterial({ color: '#b8c0c8', roughness: 0.55, metalness: 0.45 });
  const postMat = new THREE.MeshStandardMaterial({ color: '#707982', roughness: 0.7, metalness: 0.4 });
  const reflMat = new THREE.MeshBasicMaterial({ color: '#f59e0b' });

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

    // Reflector on every 2nd post
    if (Math.round(d / step) % 2 === 0) {
      const refl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), reflMat);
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
 * InstancedMesh Japanese cedar/cypress trees & roadside bushes (2 draw calls for 280+ trees!).
 */
export function buildInstancedFoliage(stageLength, getCenterX, getY, density = 1.0) {
  const group = new THREE.Group();
  const count = Math.round(180 * density);

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.32, 2.4, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4a3728', roughness: 0.92 });
  const crownGeo = new THREE.ConeGeometry(1.85, 5.2, 6);
  const crownMat = new THREE.MeshStandardMaterial({ color: '#2d4c2b', roughness: 0.88, flatShading: true });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, count);
  trunks.castShadow = true;
  crowns.castShadow = true;
  crowns.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const frac = i / count;
    const z = 12 - frac * (stageLength + 30) + ((i * 7.3) % 5) - 2.5;
    const cx = getCenterX(z);
    const side = i % 2 === 0 ? 1 : -1;
    const offset = 10.5 + ((i * 17.7) % 34);
    const x = cx + side * offset;
    const y = getY(z) - 0.1;
    const scale = 0.72 + ((i * 11.3) % 10) * 0.085;

    dummy.position.set(x, y + 1.2 * scale, z);
    dummy.scale.set(scale, scale, scale);
    dummy.rotation.set(0, i * 1.1, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, y + 4.0 * scale, z);
    dummy.scale.set(scale, scale * (0.95 + (i % 3) * 0.12), scale);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);

    // Subtle autumn/mossy color variation
    const hueShift = (i % 5) * 0.025;
    color.setHSL(0.28 - hueShift, 0.32, 0.20 + (i % 4) * 0.025);
    crowns.setColorAt(i, color);
  }

  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  group.add(trunks, crowns);
  return group;
}

/**
 * Weathered Japanese Driving School Headquarters (教習所校舎) for the tutorial stage.
 */
export function buildDrivingSchoolBuilding() {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: '#c8c3b8', roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.85 });
  const winMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.4 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(14, 5.2, 8.5), wallMat);
  body.position.y = 2.6;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.BoxGeometry(14.6, 0.5, 9.1), roofMat);
  roof.position.y = 5.4;
  g.add(roof);

  for (let i = -2; i <= 2; i++) {
    const win = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.3), winMat);
    win.position.set(i * 2.5, 3.2, 4.28);
    g.add(win);
  }

  // Rooftop signboard
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1e3a5f';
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
    new THREE.PlaneGeometry(9.5, 2.1),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 })
  );
  sign.position.set(0, 6.7, 3.9);
  g.add(sign);

  return g;
}

/**
 * Iconic weathered roadside Japanese Vending Machine (自販機).
 */
export function buildVendingMachine() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 1.95, 0.75),
    new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.65, metalness: 0.25 })
  );
  body.position.y = 0.975;
  body.castShadow = true;
  g.add(body);

  const display = new THREE.Mesh(
    new THREE.PlaneGeometry(0.88, 0.78),
    new THREE.MeshBasicMaterial({ color: '#fef08a' })
  );
  display.position.set(0, 1.32, 0.38);
  g.add(display);

  return g;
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
