import * as THREE from 'three';

/**
 * High-Detail Procedural PBR Japanese Cab-Over Kei Truck (軽トラ)
 * Replaces the crude low-poly prototype GLB with beveled ExtrudeGeometry cab,
 * 32-segment rounded steering wheel, molded dashboard, corrugated cargo bed,
 * mud-terrain tires with steel rims & lug nuts, recessed headlights,
 * authentic Japanese yellow kei plate, and toggleable 3D Snorkel intake pipe.
 *
 * Preserves exact rig pivot names used by worldBuilder.js & main.js:
 *   SteeringWheelPivot, GearShifterPivot, WiperLPivot, WiperRPivot,
 *   WheelFL, WheelFR, WheelRL, WheelRR, SnorkelAssembly
 */

function createLicensePlateTexture(textTop = '横浜 480', textBottom = 'あ 19-87') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  // Authentic Japanese Kei commercial/private yellow plate
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, 246, 118);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 30px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(textTop, 128, 44);
  ctx.font = 'bold 52px monospace';
  ctx.fillText(textBottom, 128, 104);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRoundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  s.moveTo(-hw + r, -hh);
  s.lineTo(hw - r, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r);
  s.quadraticCurveTo(hw, hh, hw - r, hh);
  s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r);
  s.lineTo(-hw, -hh + r);
  s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function buildDetailedWheel(isLeft) {
  const pivot = new THREE.Group();

  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#1b1d21',
    roughness: 0.88,
    metalness: 0.04,
  });
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: '#b8c0ca',
    roughness: 0.34,
    metalness: 0.78,
    clearcoat: 0.4,
    envMapIntensity: 1.5,
  });
  const hubMat = new THREE.MeshStandardMaterial({
    color: '#374151',
    roughness: 0.45,
    metalness: 0.72,
  });

  // Rounded tire carcass (32 segments)
  const tireGeo = new THREE.CylinderGeometry(0.285, 0.285, 0.165, 32);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, rubberMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  pivot.add(tire);

  // Sidewall shoulders (torus rings for realistic curved tire profile)
  const sideRingGeo = new THREE.TorusGeometry(0.235, 0.048, 12, 32);
  sideRingGeo.rotateY(Math.PI / 2);
  for (const sx of [-0.045, 0.045]) {
    const ring = new THREE.Mesh(sideRingGeo, rubberMat);
    ring.position.x = sx;
    pivot.add(ring);
  }

  // Mud-terrain tread lugs around circumference
  const lugGeo = new THREE.BoxGeometry(0.155, 0.022, 0.036);
  for (let i = 0; i < 18; i++) {
    const ang = (i / 18) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, rubberMat);
    lug.position.set(0, Math.cos(ang) * 0.282, Math.sin(ang) * 0.282);
    lug.rotation.x = ang;
    pivot.add(lug);
  }

  // Steel rim barrel + dish
  const rimGeo = new THREE.CylinderGeometry(0.17, 0.17, 0.172, 24);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, rimMat);
  pivot.add(rim);

  const sideSign = isLeft ? -1 : 1;
  const hubGeo = new THREE.CylinderGeometry(0.055, 0.062, 0.045, 16);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, hubMat);
  hub.position.x = sideSign * 0.075;
  pivot.add(hub);

  // 4 steel lug nuts
  const nutGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.024, 6);
  nutGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const nut = new THREE.Mesh(nutGeo, rimMat);
    nut.position.set(sideSign * 0.088, Math.cos(ang) * 0.085, Math.sin(ang) * 0.085);
    pivot.add(nut);
  }

  return pivot;
}

export function buildHighDetailKeiTruck() {
  const root = new THREE.Group();
  root.name = 'HighDetailKeiTruck';

  // --- Photoreal PBR Materials ---
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: '#ecece8',
    roughness: 0.28,
    metalness: 0.12,
    clearcoat: 0.88,
    clearcoatRoughness: 0.14,
    envMapIntensity: 1.45,
  });
  const bumperMat = new THREE.MeshStandardMaterial({
    color: '#252930',
    roughness: 0.72,
    metalness: 0.12,
  });
  const chassisMat = new THREE.MeshStandardMaterial({
    color: '#1b1f24',
    roughness: 0.82,
    metalness: 0.35,
  });
  const interiorMat = new THREE.MeshStandardMaterial({
    color: '#2e333a',
    roughness: 0.82,
    metalness: 0.06,
  });
  const dashTopMat = new THREE.MeshStandardMaterial({
    color: '#23272d',
    roughness: 0.76,
    metalness: 0.08,
  });
  const seatMat = new THREE.MeshStandardMaterial({
    color: '#3f3d3a',
    roughness: 0.92,
    metalness: 0.02,
  });
  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: '#d8dee6',
    roughness: 0.14,
    metalness: 0.92,
    envMapIntensity: 2.0,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#9ec5dc',
    roughness: 0.06,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.24,
    envMapIntensity: 2.1,
  });
  const bedFloorMat = new THREE.MeshStandardMaterial({
    color: '#393e44',
    roughness: 0.78,
    metalness: 0.38,
  });
  const tailLightMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#ef4444',
    emissiveIntensity: 1.15,
    roughness: 0.22,
  });
  const amberSignalMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    emissive: '#d97706',
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });

  // --- 1. Underbody Ladder Frame & Axles ---
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.14, 3.05), chassisMat);
  frame.position.set(0, 0.36, 0.06);
  frame.castShadow = true;
  root.add(frame);

  for (const az of [-0.95, 0.98]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.32, 12), chassisMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.29, az);
    root.add(axle);
  }

  // Rear differential pumpkin
  const diff = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), chassisMat);
  diff.position.set(0, 0.29, 0.98);
  root.add(diff);

  // Exhaust muffler & tailpipe
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.48, 12), chromeMat);
  muffler.rotation.x = Math.PI / 2;
  muffler.position.set(0.36, 0.31, 1.32);
  root.add(muffler);
  const tailPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.32, 10), chromeMat);
  tailPipe.rotation.x = Math.PI / 2 + 0.12;
  tailPipe.position.set(0.41, 0.29, 1.62);
  root.add(tailPipe);

  // --- 2. Cab-Over Front Body (Beveled Kei Truck Nose & Doors) ---
  // Front lower cab nose (sloped, beveled ExtrudeGeometry)
  const noseShape = createRoundedRectShape(1.42, 0.62, 0.08);
  const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelSegments: 4,
    steps: 1,
    bevelSize: 0.045,
    bevelThickness: 0.045,
  });
  noseGeo.center();
  const frontNose = new THREE.Mesh(noseGeo, paintMat);
  frontNose.position.set(0, 0.78, -1.28);
  frontNose.castShadow = true;
  frontNose.receiveShadow = true;
  root.add(frontNose);

  // Front sculpted matte-black bumper
  const bumperShape = createRoundedRectShape(1.48, 0.20, 0.05);
  const bumperGeo = new THREE.ExtrudeGeometry(bumperShape, {
    depth: 0.18,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  });
  bumperGeo.center();
  const frontBumper = new THREE.Mesh(bumperGeo, bumperMat);
  frontBumper.position.set(0, 0.43, -1.52);
  frontBumper.castShadow = true;
  root.add(frontBumper);

  // Black front radiator grille with horizontal slats
  const grille = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.19, 0.04), bumperMat);
  grille.position.set(0, 0.76, -1.54);
  root.add(grille);
  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.80, 0.018, 0.048), chromeMat);
    slat.position.set(0, 0.76 + i * 0.055, -1.545);
    root.add(slat);
  }
  // Chrome front emblem
  const emblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), chromeMat);
  emblem.scale.set(1.2, 1.0, 0.35);
  emblem.position.set(0, 0.94, -1.545);
  root.add(emblem);

  // Front & Rear authentic Japanese Yellow Kei License Plates
  const plateTex = createLicensePlateTexture();
  const plateMat = new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.35, metalness: 0.18 });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.012), plateMat);
  frontPlate.position.set(0, 0.43, -1.635);
  root.add(frontPlate);
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.012), plateMat);
  rearPlate.position.set(-0.26, 0.44, 1.72);
  root.add(rearPlate);

  // Recessed Headlight Housings + Amber Turn Signals
  for (const sx of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.05), bumperMat);
    bezel.position.set(sx * 0.56, 0.76, -1.535);
    root.add(bezel);
    const reflector = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.045, 0.04, 16), chromeMat);
    reflector.rotation.x = Math.PI / 2;
    reflector.position.set(sx * 0.54, 0.76, -1.545);
    root.add(reflector);
    const turnSig = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 0.04), amberSignalMat);
    turnSig.position.set(sx * 0.655, 0.76, -1.542);
    root.add(turnSig);
  }

  // Cab floor pan & rear cab bulkhead wall
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.28), chassisMat);
  cabFloor.position.set(0, 0.48, -0.78);
  root.add(cabFloor);

  const rearWallLower = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.66, 0.08), paintMat);
  rearWallLower.position.set(0, 0.84, -0.16);
  rearWallLower.castShadow = true;
  root.add(rearWallLower);

  // Rear cab window frame pillars (keeps rearview mirror sightline clear!)
  for (const sx of [-1, 1]) {
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.64, 0.11), paintMat);
    bPillar.position.set(sx * 0.68, 1.46, -0.18);
    bPillar.castShadow = true;
    root.add(bPillar);
  }
  const rearWindowGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.52), glassMat);
  rearWindowGlass.position.set(0, 1.46, -0.18);
  rearWindowGlass.rotation.y = Math.PI;
  root.add(rearWindowGlass);

  // Left & Right Cab Doors (beveled panels + door handles + window sills)
  for (const sx of [-1, 1]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.64, 0.96), paintMat);
    door.position.set(sx * 0.71, 0.82, -0.68);
    door.castShadow = true;
    door.receiveShadow = true;
    root.add(door);

    const doorTrim = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.56, 0.88), interiorMat);
    doorTrim.position.set(sx * 0.67, 0.82, -0.68);
    root.add(doorTrim);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.12), bumperMat);
    handle.position.set(sx * 0.755, 0.98, -0.40);
    root.add(handle);

    // Sloped A-pillars framing the windshield
    const aCurve = new THREE.LineCurve3(
      new THREE.Vector3(sx * 0.70, 1.10, -1.36),
      new THREE.Vector3(sx * 0.67, 1.74, -1.04)
    );
    const aPillar = new THREE.Mesh(new THREE.TubeGeometry(aCurve, 6, 0.044, 10, false), paintMat);
    aPillar.castShadow = true;
    root.add(aPillar);

    // Side mirrors mounted on realistic tubular brackets
    const mirrorArm = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.18, 8), bumperMat);
    mirrorArm.rotation.z = Math.PI / 2;
    mirrorArm.position.set(sx * 0.80, 1.16, -1.18);
    root.add(mirrorArm);
    const mirrorHousing = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.21, 0.12), bumperMat);
    mirrorHousing.position.set(sx * 0.89, 1.23, -1.18);
    root.add(mirrorHousing);
    const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.18), chromeMat);
    mirrorGlass.position.set(sx * 0.89, 1.23, -1.115);
    root.add(mirrorGlass);
  }

  // Beveled Cab Roof (gentle crown)
  const roofShape = createRoundedRectShape(1.42, 0.94, 0.09);
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.035,
    bevelThickness: 0.03,
  });
  roofGeo.rotateX(Math.PI / 2);
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, paintMat);
  roof.position.set(0, 1.76, -0.60);
  roof.castShadow = true;
  roof.receiveShadow = true;
  root.add(roof);

  // Subtle front windshield tint pane (very clear so Bloom & PBR road shine through)
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.30, 0.68), glassMat);
  windshield.position.set(0, 1.42, -1.20);
  windshield.rotation.x = -0.44;
  root.add(windshield);

  // --- 3. Detailed Cab Interior (Dashboard, Steering Wheel, Shifter, Seats) ---
  const dashBody = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.30, 0.38), dashTopMat);
  dashBody.position.set(0, 0.97, -1.20);
  root.add(dashBody);

  // Molded gauge cluster hood on right-hand-drive side
  const gaugeHood = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.17, 0.24), interiorMat);
  gaugeHood.position.set(0.32, 1.12, -1.12);
  root.add(gaugeHood);

  // Center stereo/HVAC console bezel + tactile Cassette Radio Deck (VR touchable!)
  const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.12), interiorMat);
  consoleBox.position.set(-0.02, 0.92, -1.04);
  root.add(consoleBox);

  const radioDeck = new THREE.Group();
  radioDeck.name = 'RadioDeckAnchor';
  radioDeck.position.set(-0.02, 0.95, -0.975);
  const radioFace = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.085, 0.02), dashTopMat);
  const radioDisplay = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.026, 0.024),
    new THREE.MeshBasicMaterial({ color: '#fbbf24' })
  );
  radioDisplay.position.set(-0.015, 0.014, 0.002);
  const radioKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 12), chromeMat);
  radioKnob.rotation.x = Math.PI / 2;
  radioKnob.position.set(0.072, 0, 0.014);
  const cassetteSlot = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.016, 0.024), bumperMat);
  cassetteSlot.position.set(-0.015, -0.02, 0.002);
  radioDeck.add(radioFace, radioDisplay, radioKnob, cassetteSlot);
  root.add(radioDeck);

  // Driver-side (Right) Inner Door Handle (`DoorHandlePivot`) for VR grab-to-dismount!
  const doorHandlePivot = new THREE.Group();
  doorHandlePivot.name = 'DoorHandlePivot';
  doorHandlePivot.position.set(0.65, 0.92, -0.68);
  const doorBezel = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.068, 0.14), dashTopMat);
  const doorLever = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.024, 0.105), chromeMat);
  doorLever.position.set(-0.022, 0, 0.008);
  doorHandlePivot.add(doorBezel, doorLever);
  root.add(doorHandlePivot);

  // Steering Column + Smooth 32-segment Steering Wheel (`SteeringWheelPivot`)
  const colShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.34, 14), interiorMat);
  colShaft.rotation.x = Math.PI / 2 + 0.45;
  colShaft.position.set(0.33, 0.98, -0.96);
  root.add(colShaft);

  const steeringPivot = new THREE.Group();
  steeringPivot.name = 'SteeringWheelPivot';
  steeringPivot.position.set(0.33, 1.04, -0.84);
  steeringPivot.rotation.x = -0.42;

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.020, 14, 36), dashTopMat);
  steeringPivot.add(wheelRim);
  const wheelHub = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.052, 0.045, 18), interiorMat);
  wheelHub.rotation.x = Math.PI / 2;
  steeringPivot.add(wheelHub);
  for (const ang of [Math.PI, 0.35, Math.PI - 0.35]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.018), interiorMat);
    spoke.position.set(Math.sin(ang) * 0.085, -Math.cos(ang) * 0.085, -0.005);
    spoke.rotation.z = ang;
    steeringPivot.add(spoke);
  }
  root.add(steeringPivot);

  // 5MT Floor Shifter (`GearShifterPivot`) with pleated rubber boot & glossy round shift knob
  const shiftBoot = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.10, 16), dashTopMat);
  shiftBoot.position.set(0.04, 0.56, -0.78);
  root.add(shiftBoot);

  const shifterPivot = new THREE.Group();
  shifterPivot.name = 'GearShifterPivot';
  shifterPivot.position.set(0.04, 0.58, -0.78);
  const shiftRod = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.28, 12), chromeMat);
  shiftRod.position.y = 0.14;
  const shiftKnob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 18, 14), dashTopMat);
  shiftKnob.scale.set(1, 1.15, 1);
  shiftKnob.position.y = 0.29;
  const knobCap = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.020, 0.008, 14), chromeMat);
  knobCap.position.y = 0.326;
  shifterPivot.add(shiftRod, shiftKnob, knobCap);
  root.add(shifterPivot);

  // Contoured Driver & Passenger Seats
  for (const sx of [-0.36, 0.34]) {
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.12, 0.44), seatMat);
    cushion.position.set(sx, 0.60, -0.56);
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.54, 0.11), seatMat);
    backrest.position.set(sx, 0.90, -0.35);
    backrest.rotation.x = -0.14;
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.09), seatMat);
    headrest.position.set(sx, 1.24, -0.31);
    root.add(cushion, backrest, headrest);
  }

  // Dual Windshield Wipers (`WiperLPivot`, `WiperRPivot`)
  for (const [name, wx] of [['WiperLPivot', -0.34], ['WiperRPivot', 0.22]]) {
    const wp = new THREE.Group();
    wp.name = name;
    wp.position.set(wx, 1.11, -1.36);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.42, 0.014), bumperMat);
    arm.position.set(0, 0.21, 0);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.34, 0.018), chassisMat);
    blade.position.set(0.012, 0.28, -0.008);
    wp.add(arm, blade);
    root.add(wp);
  }

  // --- 4. Corrugated Kei Truck Cargo Bed (荷台 + 鳥居ガード + テールランプ) ---
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.08, 1.82), bedFloorMat);
  bedFloor.position.set(0, 0.60, 0.78);
  bedFloor.castShadow = true;
  bedFloor.receiveShadow = true;
  root.add(bedFloor);

  // Side gates with horizontal strengthening ribs
  for (const sx of [-1, 1]) {
    const sideGate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 1.84), paintMat);
    sideGate.position.set(sx * 0.71, 0.79, 0.78);
    sideGate.castShadow = true;
    sideGate.receiveShadow = true;
    root.add(sideGate);

    for (const ry of [0.71, 0.87]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.028, 1.80), paintMat);
      rib.position.set(sx * 0.715, ry, 0.78);
      root.add(rib);
    }
    // Black rubber mudflap behind rear wheels
    const mudFlap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.02), bumperMat);
    mudFlap.position.set(sx * 0.59, 0.30, 1.38);
    root.add(mudFlap);
  }

  // Tailgate + rear latches + recessed brake/turn tail lights
  const tailGate = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.34, 0.06), paintMat);
  tailGate.position.set(0, 0.79, 1.68);
  tailGate.castShadow = true;
  root.add(tailGate);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 0.10), bumperMat);
  rearBumper.position.set(0, 0.48, 1.66);
  root.add(rearBumper);

  for (const sx of [-1, 1]) {
    const tailRed = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.085, 0.04), tailLightMat);
    tailRed.position.set(sx * 0.52, 0.52, 1.70);
    root.add(tailRed);
    const tailAmb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.085, 0.04), amberSignalMat);
    tailAmb.position.set(sx * 0.65, 0.52, 1.70);
    root.add(tailAmb);
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.09, 0.03), chromeMat);
    latch.position.set(sx * 0.73, 0.84, 1.68);
    root.add(latch);
  }

  // Iconic Kei Truck Headache Rack (鳥居ガード behind cab)
  const rackMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.35, metalness: 0.45 });
  for (const sx of [-0.67, 0.67]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.86, 10), rackMat);
    post.position.set(sx, 1.36, -0.11);
    root.add(post);
  }
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.40, 10), rackMat);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.set(0, 1.79, -0.11);
  root.add(topBar);
  const midBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.36, 10), rackMat);
  midBar.rotation.z = Math.PI / 2;
  midBar.position.set(0, 1.44, -0.11);
  root.add(midBar);

  // --- 5. Upgradeable 3D Snorkel Intake Pipe (`SnorkelAssembly`, toggled when crafted!) ---
  const snorkel = new THREE.Group();
  snorkel.name = 'SnorkelAssembly';
  snorkel.visible = false;
  const snorkelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.75, 0.88, -1.24),
    new THREE.Vector3(-0.77, 1.12, -1.30),
    new THREE.Vector3(-0.74, 1.76, -1.04),
    new THREE.Vector3(-0.73, 1.88, -1.02),
  ]);
  const snorkelPipe = new THREE.Mesh(new THREE.TubeGeometry(snorkelCurve, 18, 0.036, 12, false), bumperMat);
  snorkelPipe.castShadow = true;
  const snorkelHead = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.13), bumperMat);
  snorkelHead.position.set(-0.73, 1.91, -1.04);
  snorkel.add(snorkelPipe, snorkelHead);
  root.add(snorkel);

  // --- 6. Four Detailed Mud-Terrain Wheels ---
  const wheelCoords = [
    ['WheelFL', -0.68, 0.29, -0.95, true],
    ['WheelFR', 0.68, 0.29, -0.95, false],
    ['WheelRL', -0.68, 0.29, 0.98, true],
    ['WheelRR', 0.68, 0.29, 0.98, false],
  ];
  for (const [name, x, y, z, isLeft] of wheelCoords) {
    const w = buildDetailedWheel(isLeft);
    w.name = name;
    w.position.set(x, y, z);
    root.add(w);
  }

  return root;
}
