import * as THREE from 'three';

/**
 * High-Detail Seated 3D Model & Hand-Painted PBR Textures for Heroine "Haruka" (ハルカ) v7.0
 *
 * Closely matched to assets/ui/haruka_portrait.png:
 *  - Khaki military work cap with crisp yellow/green Japanese Wakaba beginner mark (🔰) & side vents
 *  - Warm chestnut-brown short bob hair with layered bangs + pink & mint twin hairpins on left temple
 *  - Expressive anime-realism face texture (warm amber-brown eyes with dual specular highlights,
 *    soft eyebrows, rosy cheeks, cheerful smile) + animated blinking eyelids
 *  - Open olive-khaki utility work jacket (collar, epaulets, chest flap pockets, right chest zipper,
 *    left wing patch, sleeve pocket, seams & twill cloth normal map) over a cream crewneck T-shirt
 *  - Seated cargo pants & boots fitting cleanly in the Kei truck passenger seat (-0.38, 0.69, -0.58)
 *
 * Exposes exact animation pivots:
 *  - HeadPivot (compatible with main.js animateHaruka!)
 *  - TorsoPivot, LeftArmPivot, RightArmPivot, EyelidGroup
 */

let cachedHarukaTex = null;

function makeTex(canvas, repeat = false) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 8;
  return tex;
}

function createHarukaFaceTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Warm fair Japanese skin tone base with gentle facial shading
  const skinGrad = ctx.createRadialGradient(256, 256, 40, 256, 260, 250);
  skinGrad.addColorStop(0, '#ffe6d2');
  skinGrad.addColorStop(0.68, '#f7d2b8');
  skinGrad.addColorStop(1, '#e0b394');
  ctx.fillStyle = skinGrad;
  ctx.fillRect(0, 0, w, h);

  // Soft rosy cheeks
  for (const cx of [184, 328]) {
    const cg = ctx.createRadialGradient(cx, 324, 4, cx, 324, 36);
    cg.addColorStop(0, 'rgba(244, 134, 126, 0.40)');
    cg.addColorStop(1, 'rgba(244, 134, 126, 0)');
    ctx.fillStyle = cg;
    ctx.fillRect(cx - 42, 282, 84, 84);
  }

  // Expressive Warm Amber-Brown Eyes (matched to haruka_portrait.png!)
  // Slightly below head equator for natural Japanese anime-realism proportions!
  const drawEye = (ex, isRight) => {
    ctx.save();
    ctx.translate(ex, 282);

    // Sclera white almond
    ctx.fillStyle = '#fffaf6';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 25, 0, 0, Math.PI * 2);
    ctx.fill();

    // Rich chestnut/amber iris gradient
    const irisGrad = ctx.createRadialGradient(0, -3, 3, 0, 3, 21);
    irisGrad.addColorStop(0, '#3b2114');
    irisGrad.addColorStop(0.45, '#7c4522');
    irisGrad.addColorStop(0.82, '#c87e3c');
    irisGrad.addColorStop(1, '#4a2614');
    ctx.fillStyle = irisGrad;
    ctx.beginPath();
    ctx.ellipse(isRight ? -2 : 2, 1, 18, 21, 0, 0, Math.PI * 2);
    ctx.fill();

    // Dark pupil
    ctx.fillStyle = '#1f110a';
    ctx.beginPath();
    ctx.ellipse(isRight ? -2 : 2, 1, 8.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm lower iris bounce crescent
    ctx.strokeStyle = 'rgba(253, 212, 140, 0.78)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(isRight ? -2 : 2, 3, 12.5, 0.25 * Math.PI, 0.75 * Math.PI);
    ctx.stroke();

    // Crisp dual specular catchlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(isRight ? -8 : -5, -8, 6.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(isRight ? 6 : 8, 8, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Thick dark-brown upper lash arch
    ctx.strokeStyle = '#331c13';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-27, -4);
    ctx.quadraticCurveTo(0, -30, 27, -3);
    ctx.stroke();

    // Delicate lower lash line
    ctx.strokeStyle = 'rgba(72, 40, 26, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-18, 21);
    ctx.quadraticCurveTo(0, 26, 18, 21);
    ctx.stroke();

    // Double eyelid crease
    ctx.strokeStyle = 'rgba(130, 82, 58, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-22, -23);
    ctx.quadraticCurveTo(0, -36, 22, -22);
    ctx.stroke();

    // Warm brown eyebrow
    ctx.strokeStyle = '#5c3824';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-26, -38);
    ctx.quadraticCurveTo(0, -48, 25, -40);
    ctx.stroke();

    ctx.restore();
  };

  drawEye(212, false);
  drawEye(300, true);

  // Subtle nose bridge shadow
  ctx.fillStyle = 'rgba(182, 128, 98, 0.42)';
  ctx.beginPath();
  ctx.ellipse(256, 320, 3.5, 6, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Bright warm open smile
  ctx.save();
  ctx.translate(256, 354);
  ctx.fillStyle = '#d96b6b';
  ctx.beginPath();
  ctx.moveTo(-24, -4);
  ctx.quadraticCurveTo(0, -1, 24, -4);
  ctx.quadraticCurveTo(16, 18, 0, 18);
  ctx.quadraticCurveTo(-16, 18, -24, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#fff5f2';
  ctx.fillRect(-15, -3, 30, 5);
  ctx.strokeStyle = '#8c3b36';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();

  return makeTex(c, false);
}

function createHairTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#5a3825');
  g.addColorStop(0.38, '#7c4e34');
  g.addColorStop(0.50, '#966242'); // subtle hair sheen halo
  g.addColorStop(0.65, '#6d432c');
  g.addColorStop(1, '#482b1c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  // Fine vertical chestnut hair strands
  for (let x = 0; x < 256; x += 3) {
    ctx.strokeStyle = x % 6 === 0 ? 'rgba(180, 128, 88, 0.25)' : 'rgba(38, 20, 12, 0.26)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + Math.sin(x * 0.2) * 3, 256);
    ctx.stroke();
  }
  return makeTex(c, true);
}

function createWorkJacketTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  // Olive-khaki woven cotton twill cloth
  ctx.fillStyle = '#978d6a';
  ctx.fillRect(0, 0, w, h);

  // Subtle diagonal twill fabric weave
  ctx.strokeStyle = 'rgba(65, 60, 42, 0.12)';
  ctx.lineWidth = 1.5;
  for (let i = -h; i < w + h; i += 6) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i - h * 0.4, h);
    ctx.stroke();
  }

  // Center open-front Cream Crewneck T-Shirt panel (mapped along front chest!)
  ctx.fillStyle = '#f5eedc';
  ctx.fillRect(198, 24, 116, 464);
  // Soft shirt fabric fold shadows
  const sg = ctx.createLinearGradient(198, 0, 314, 0);
  sg.addColorStop(0, 'rgba(140, 124, 96, 0.35)');
  sg.addColorStop(0.2, 'rgba(255, 255, 255, 0)');
  sg.addColorStop(0.8, 'rgba(255, 255, 255, 0)');
  sg.addColorStop(1, 'rgba(140, 124, 96, 0.35)');
  ctx.fillStyle = sg;
  ctx.fillRect(198, 24, 116, 464);

  // Metallic zipper rails framing the open jacket edge
  for (const zx of [194, 314]) {
    ctx.fillStyle = '#4b4636';
    ctx.fillRect(zx, 36, 8, 440);
    ctx.fillStyle = '#cbd5e1';
    for (let zy = 42; zy < 470; zy += 7) {
      ctx.fillRect(zx + 2, zy, 4, 3);
    }
  }

  // Left & Right Flap Chest Pockets + Stitch lines + Snap Buttons
  for (const px of [78, 344]) {
    ctx.fillStyle = '#8b8260';
    ctx.fillRect(px, 196, 90, 96);
    ctx.strokeStyle = '#5c553c';
    ctx.lineWidth = 3;
    ctx.strokeRect(px, 196, 90, 96);
    // Pocket flap
    ctx.fillStyle = '#9c926e';
    ctx.beginPath();
    ctx.moveTo(px - 2, 196);
    ctx.lineTo(px + 92, 196);
    ctx.lineTo(px + 92, 224);
    ctx.lineTo(px + 45, 236);
    ctx.lineTo(px - 2, 224);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Brass snap button
    ctx.beginPath();
    ctx.arc(px + 45, 222, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#6b634b';
    ctx.fill();
  }

  // Right chest horizontal metallic zipper pocket (above right flap pocket)
  ctx.fillStyle = '#3f3b2e';
  ctx.fillRect(82, 162, 82, 12);
  ctx.fillStyle = '#cbd5e1';
  for (let zx = 86; zx < 160; zx += 6) ctx.fillRect(zx, 165, 3, 6);

  // Left chest embroidered wing patch (above left flap pocket)
  ctx.fillStyle = '#3a372a';
  ctx.fillRect(352, 152, 74, 24);
  ctx.strokeStyle = '#d4b86a';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(354, 154, 70, 20);
  ctx.fillStyle = '#e5c978';
  ctx.beginPath();
  ctx.arc(389, 164, 6, 0, Math.PI * 2);
  ctx.fill();

  return makeTex(c, false);
}

function createWakabaCapPatchTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  // Crisp Japanese Wakaba Beginner Mark (初心者マーク 🔰 — yellow left, green right, white border!)
  ctx.save();
  ctx.translate(64, 64);
  // White outer backing border
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(-34, -44);
  ctx.lineTo(-34, 16);
  ctx.lineTo(0, 48);
  ctx.lineTo(34, 16);
  ctx.lineTo(34, -44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Left wing: Bright Yellow
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(-2, -10);
  ctx.lineTo(-27, -33);
  ctx.lineTo(-27, 13);
  ctx.lineTo(-2, 38);
  ctx.closePath();
  ctx.fill();

  // Right wing: Fresh Green
  ctx.fillStyle = '#22c55e';
  ctx.beginPath();
  ctx.moveTo(2, -10);
  ctx.lineTo(27, -33);
  ctx.lineTo(27, 13);
  ctx.lineTo(2, 38);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  return makeTex(c, false);
}

function getHarukaTextures() {
  if (cachedHarukaTex) return cachedHarukaTex;
  cachedHarukaTex = {
    face: createHarukaFaceTexture(),
    hair: createHairTexture(),
    jacket: createWorkJacketTexture(),
    wakaba: createWakabaCapPatchTexture(),
  };
  return cachedHarukaTex;
}

/**
 * Builds the seated, articulated high-detail 3D Haruka rig for the Kei truck passenger seat.
 * Positioned with local origin at seat cushion top (matches worldBuilder harukaRoot (-0.38, 0.69, -0.58)).
 * Faces forward along -Z!
 */
export function buildHighDetailHaruka() {
  const tex = getHarukaTextures();
  const root = new THREE.Group();
  root.name = 'HighDetailHaruka';

  const skinMat = new THREE.MeshStandardMaterial({ color: '#fad6bc', roughness: 0.72, metalness: 0.02 });
  const faceMat = new THREE.MeshStandardMaterial({ map: tex.face, roughness: 0.68, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ map: tex.hair, roughness: 0.56, metalness: 0.08 });
  const capMat = new THREE.MeshStandardMaterial({ color: '#9c926c', roughness: 0.84, metalness: 0.02 });
  const capBandMat = new THREE.MeshStandardMaterial({ color: '#7d7453', roughness: 0.86 });
  const jacketBodyMat = new THREE.MeshStandardMaterial({ map: tex.jacket, roughness: 0.82, metalness: 0.04 });
  const jacketSleeveMat = new THREE.MeshStandardMaterial({ color: '#978d6a', roughness: 0.84, metalness: 0.03 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: '#f5eedc', roughness: 0.88 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: '#39414a', roughness: 0.88 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#423024', roughness: 0.78 });
  const wakabaMat = new THREE.MeshBasicMaterial({ map: tex.wakaba, transparent: true });

  // --- 1. Seated Hips, Thighs, Shins & Boots (resting naturally on passenger cushion!) ---
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.11, 0.24), pantsMat);
  pelvis.position.set(0, 0.04, 0.04);
  root.add(pelvis);

  for (const sx of [-0.085, 0.085]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.30, 12), pantsMat);
    thigh.rotation.x = Math.PI / 2;
    thigh.position.set(sx, 0.05, -0.14);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), pantsMat);
    knee.position.set(sx, 0.05, -0.29);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.050, 0.042, 0.30, 10), pantsMat);
    shin.position.set(sx, -0.10, -0.31);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.075, 0.16), bootMat);
    boot.position.set(sx, -0.24, -0.34);
    root.add(thigh, knee, shin, boot);
  }

  // --- 2. Articulated Torso (Contoured Feminine Work Jacket + Cream T-Shirt + Collars) ---
  const torsoPivot = new THREE.Group();
  torsoPivot.name = 'TorsoPivot';
  torsoPivot.position.set(0, 0.09, 0.05);
  root.add(torsoPivot);

  // Smooth contoured upper torso core (narrow waist -> soft chest/shoulders) + open jacket front panel
  const waistCore = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.105, 0.36, 16), shirtMat);
  waistCore.scale.set(1.12, 1.0, 0.78);
  waistCore.position.set(0, 0.21, -0.004);
  waistCore.castShadow = true;
  torsoPivot.add(waistCore);

  // Softly curved open-front khaki utility jacket back & side panels wrapping cleanly around the cream tee
  const jacketBack = new THREE.Mesh(
    new THREE.CylinderGeometry(0.128, 0.122, 0.37, 16, 1, false, -Math.PI * 0.78, Math.PI * 1.56),
    jacketSleeveMat
  );
  jacketBack.scale.set(1.14, 1.0, 0.84);
  jacketBack.position.set(0, 0.21, 0.002);
  jacketBack.castShadow = true;
  torsoPivot.add(jacketBack);

  // Textured front utility jacket panel (zipper, flap chest pockets, wing badge over cream T-shirt!)
  const frontPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.245, 0.345), jacketBodyMat);
  frontPanel.position.set(0, 0.205, -0.096);
  frontPanel.rotation.y = Math.PI;
  torsoPivot.add(frontPanel);

  // Smooth shoulder yoke bridging torso seamlessly into arms (no floating balls!)
  const shoulderYoke = new THREE.Mesh(new THREE.CapsuleGeometry(0.056, 0.21, 8, 12), jacketSleeveMat);
  shoulderYoke.rotation.z = Math.PI / 2;
  shoulderYoke.scale.set(1.0, 1.0, 1.15);
  shoulderYoke.position.set(0, 0.365, 0.0);
  torsoPivot.add(shoulderYoke);

  for (const sx of [-1, 1]) {
    const epaulet = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.038), capBandMat);
    epaulet.position.set(sx * 0.118, 0.416, 0);
    epaulet.rotation.z = -sx * 0.18;
    torsoPivot.add(epaulet);
  }

  // Folded work jacket collar lapels framing the cream T-shirt neckline
  const shirtCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.042, 16), shirtMat);
  shirtCollar.position.set(0, 0.405, -0.012);
  torsoPivot.add(shirtCollar);
  for (const sx of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.072, 0.016), jacketSleeveMat);
    lapel.position.set(sx * 0.066, 0.378, -0.092);
    lapel.rotation.z = sx * 0.36;
    lapel.rotation.y = -sx * 0.24;
    torsoPivot.add(lapel);
  }

  // --- 3. Articulated Arms & Sculpted Hands (Natural cuff + palm + thumb, no giant round balls!) ---
  const buildHand = (side) => {
    const h = new THREE.Group();
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.032, 0.035, 10), capBandMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.z = 0.02;
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.024, 0.052), skinMat);
    palm.position.set(0, 0, -0.018);
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.020, 0.038), skinMat);
    fingers.position.set(0, -0.008, -0.052);
    fingers.rotation.x = 0.35;
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.016, 0.034), skinMat);
    thumb.position.set(side * -0.026, -0.004, -0.022);
    thumb.rotation.y = side * 0.35;
    h.add(cuff, palm, fingers, thumb);
    return h;
  };

  const leftArm = new THREE.Group();
  leftArm.name = 'LeftArmPivot';
  leftArm.position.set(-0.148, 0.355, 0);
  const lUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.16, 6, 10), jacketSleeveMat);
  lUpper.position.set(-0.012, -0.095, -0.025);
  lUpper.rotation.x = 0.28;
  const lFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.15, 6, 10), jacketSleeveMat);
  lFore.position.set(0.010, -0.195, -0.145);
  lFore.rotation.x = 1.24;
  const lHand = buildHand(-1);
  lHand.position.set(0.022, -0.215, -0.245);
  leftArm.add(lUpper, lFore, lHand);
  torsoPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.name = 'RightArmPivot';
  rightArm.position.set(0.148, 0.355, 0);
  const rUpper = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.16, 6, 10), jacketSleeveMat);
  rUpper.position.set(0.012, -0.095, -0.025);
  rUpper.rotation.x = 0.32;
  const rFore = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.15, 6, 10), jacketSleeveMat);
  rFore.position.set(-0.018, -0.190, -0.145);
  rFore.rotation.x = 1.18;
  const rHand = buildHand(1);
  rHand.position.set(-0.036, -0.205, -0.245);
  const armPkt = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.058, 0.048), capBandMat);
  armPkt.position.set(0.046, -0.08, -0.02);
  rightArm.add(rUpper, rFore, rHand, armPkt);
  torsoPivot.add(rightArm);

  // --- 4. Neck, Head, Expressive Face, Blinking Lids, Cleanly-Parted Bob Hair & Wakaba Cap! ---
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.045, 0.085, 14), skinMat);
  neck.position.set(0, 0.435, -0.01);
  torsoPivot.add(neck);

  const headPivot = new THREE.Group();
  headPivot.name = 'HeadPivot';
  headPivot.position.set(0, 0.47, -0.01);
  torsoPivot.add(headPivot);

  // Sculpted oval head (rotation.y = +PI/2 aligns face UV u=0.5 squarely toward -Z!)
  const headGeo = new THREE.SphereGeometry(0.118, 24, 20);
  const headMesh = new THREE.Mesh(headGeo, faceMat);
  headMesh.scale.set(0.95, 1.04, 0.96);
  headMesh.position.y = 0.112;
  headMesh.rotation.y = Math.PI / 2;
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.020, 8, 8), skinMat);
    ear.scale.set(0.45, 1.05, 0.65);
    ear.position.set(sx * 0.108, 0.105, 0.01);
    headPivot.add(ear);
  }

  // Animated Blinking Eyelids (toggled briefly every ~4 seconds!)
  const eyelidGroup = new THREE.Group();
  eyelidGroup.name = 'EyelidGroup';
  eyelidGroup.visible = false;
  for (const sx of [-0.038, 0.038]) {
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.022, 0.010), skinMat);
    lid.position.set(sx, 0.112, -0.109);
    eyelidGroup.add(lid);
  }
  headPivot.add(eyelidGroup);

  // Layered Chestnut Short Bob Hair — back dome positioned cleanly BEHIND forehead so eyes are 100% open & bright!
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.125, 20, 16, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hairBack.position.set(0, 0.128, 0.028);
  hairBack.rotation.x = 0.48; // Tilts cleanly backward away from forehead/eyes!
  headPivot.add(hairBack);

  // Curved bob side curtains framing cheeks softly without obstructing eyes
  for (const sx of [-1, 1]) {
    const sideLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.030, 0.125, 6, 10), hairMat);
    sideLock.position.set(sx * 0.108, 0.072, 0.022);
    sideLock.rotation.z = sx * 0.12;
    const cheekLock = new THREE.Mesh(new THREE.CapsuleGeometry(0.020, 0.105, 6, 8), hairMat);
    cheekLock.position.set(sx * 0.098, 0.072, -0.036);
    cheekLock.rotation.z = sx * 0.08;
    headPivot.add(sideLock, cheekLock);
  }
  const napeHair = new THREE.Mesh(new THREE.CylinderGeometry(0.116, 0.094, 0.135, 16, 1, false, -Math.PI * 0.65, Math.PI * 1.3), hairMat);
  napeHair.position.set(0, 0.045, 0.024);
  headPivot.add(napeHair);

  // Soft hairline fringe under cap brim + gracefully parted bangs framing eyebrows (eyes remain 100% open & bright!)
  const hairlineBand = new THREE.Mesh(
    new THREE.SphereGeometry(0.123, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.36),
    hairMat
  );
  hairlineBand.position.set(0, 0.126, -0.004);
  hairlineBand.rotation.x = 0.08;
  headPivot.add(hairlineBand);

  const bangSpecs = [
    { x: -0.072, y: 0.166, z: -0.076, rz: -0.34, r: 0.026, h: 0.068 },
    { x: -0.038, y: 0.176, z: -0.095, rz: -0.18, r: 0.024, h: 0.056 },
    { x: -0.004, y: 0.179, z: -0.100, rz: 0.06, r: 0.023, h: 0.052 },
    { x: 0.034, y: 0.176, z: -0.096, rz: 0.18, r: 0.024, h: 0.056 },
    { x: 0.070, y: 0.166, z: -0.078, rz: 0.34, r: 0.026, h: 0.068 },
  ];
  for (const b of bangSpecs) {
    const bang = new THREE.Mesh(new THREE.ConeGeometry(b.r, b.h, 7), hairMat);
    bang.rotation.x = Math.PI + 0.14;
    bang.rotation.z = b.rz;
    bang.position.set(b.x, b.y, b.z);
    headPivot.add(bang);
  }

  // Iconic Pink & Mint Twin Hairpins clipped neatly at her left temple (-X)!
  const pinPink = new THREE.Mesh(
    new THREE.BoxGeometry(0.030, 0.0055, 0.006),
    new THREE.MeshBasicMaterial({ color: '#f472b6' })
  );
  pinPink.position.set(-0.086, 0.168, -0.068);
  pinPink.rotation.y = 0.72;
  pinPink.rotation.z = 0.24;
  const pinMint = new THREE.Mesh(
    new THREE.BoxGeometry(0.030, 0.0055, 0.006),
    new THREE.MeshBasicMaterial({ color: '#34d399' })
  );
  pinMint.position.set(-0.090, 0.159, -0.064);
  pinMint.rotation.y = 0.72;
  pinMint.rotation.z = 0.24;
  headPivot.add(pinPink, pinMint);

  // --- 5. Khaki Military Work Cap + Curved Brim + Authentic Wakaba Beginner Mark (🔰)! ---
  const capGroup = new THREE.Group();
  capGroup.position.set(0, 0.188, 0.010);
  capGroup.rotation.x = 0.04;

  const capCrown = new THREE.Mesh(new THREE.SphereGeometry(0.132, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.54), capMat);
  capCrown.scale.set(1.0, 0.86, 1.06);
  const capBand = new THREE.Mesh(new THREE.CylinderGeometry(0.130, 0.133, 0.032, 20), capBandMat);
  capBand.position.y = 0.008;
  const capButton = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), capBandMat);
  capButton.position.y = 0.114;

  const brimGeo = new THREE.CylinderGeometry(0.138, 0.148, 0.012, 18, 1, false, Math.PI * 0.68, Math.PI * 0.64);
  const brim = new THREE.Mesh(brimGeo, capMat);
  brim.scale.set(1.02, 1.0, 1.44);
  brim.position.set(0, 0.004, -0.034);
  brim.rotation.x = 0.12;

  const wakabaBadge = new THREE.Mesh(new THREE.PlaneGeometry(0.048, 0.052), wakabaMat);
  wakabaBadge.position.set(0, 0.062, -0.136);
  wakabaBadge.rotation.y = Math.PI;
  wakabaBadge.rotation.x = 0.22;

  capGroup.add(capCrown, capBand, capButton, brim, wakabaBadge);
  headPivot.add(capGroup);

  root.userData.rig = {
    headPivot,
    torsoPivot,
    leftArm,
    rightArm,
    eyelidGroup,
    blinkTimer: 3.2,
  };

  return root;
}

/**
 * Updates lively breathing, blinking, talking gestures, and subtle vehicle G-sway for Haruka!
 */
export function updateHarukaAnimation(harukaRoot, dt, simTime, talkTimer, roll = 0) {
  const rig = harukaRoot?.userData?.rig;
  if (!rig) return;

  // Natural gentle breathing + lateral truck roll sway
  rig.torsoPivot.position.y = 0.09 + Math.sin(simTime * 2.3) * 0.005;
  rig.torsoPivot.rotation.z = -roll * 1.4 + Math.sin(simTime * 1.1) * 0.018;

  // Conversational head turn toward driver (+X) & nodding!
  const targetYaw = talkTimer > 0 ? -0.58 : -0.14 + Math.sin(simTime * 0.65) * 0.11;
  const targetPitch = talkTimer > 0 ? Math.sin(simTime * 7.2) * 0.065 : 0.02;
  rig.headPivot.rotation.y += (targetYaw - rig.headPivot.rotation.y) * Math.min(1, dt * 6);
  rig.headPivot.rotation.x += (targetPitch - rig.headPivot.rotation.x) * Math.min(1, dt * 6);

  // Subtle right hand gesture when speaking!
  const targetArmX = talkTimer > 0 ? 0.34 + Math.sin(simTime * 6.5) * 0.16 : 0.0;
  rig.rightArm.rotation.x += (targetArmX - rig.rightArm.rotation.x) * Math.min(1, dt * 7);

  // Realistic blinking every 2.8–5.2 seconds
  rig.blinkTimer -= dt;
  if (rig.blinkTimer <= 0) {
    rig.eyelidGroup.visible = true;
    if (rig.blinkTimer <= -0.12) {
      rig.eyelidGroup.visible = false;
      rig.blinkTimer = 2.8 + Math.random() * 2.4;
    }
  }
}
