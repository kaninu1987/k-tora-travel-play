import * as THREE from 'three';
import { getKeiTruckTextureSuite } from './keiTruckTextures.js';

/**
 * Realistic 1990s Japanese Cab-Over Kei Truck (軽トラ — Carry/Hijet inspired) v6.1
 *
 * Built with real automotive proportions, hollow shell cab (zero nose-into-dash clipping!),
 * curved wheel-arch door panels, rubber weatherstripping, fluted halogen headlights,
 * wrap-around matte bumper, corrugated steel bed with rope hooks & latches, headache rack
 * with twin bars & side horns, ladder chassis + leaf springs + rear axle & differential,
 * 12-inch dished steel wheels + knobby 145R12 tires, and a richly detailed 1990s RHD cab interior:
 *  - Textured charcoal dashboard with passenger tray, glovebox, road map & emergency flare
 *  - Center cluster with louvered vents, red hazard switch, manual HVAC sliders & cassette deck
 *  - Hooded analog instrument binnacle, 3-spoke urethane steering wheel, column stalks & ignition key
 *  - Pleated 4-fold rubber shift boot + H-pattern 5MT knob, handbrake lever, ribbed floor mats
 *  - Animated hanging 3-pedal assembly (Clutch / Brake / Gas)
 *  - Worn vinyl + plaid moquette seats (with silver duct-tape patch!), seatbelts, door cards & window cranks
 *  - Felt headliner, dual sun visors, rearview mirror, dome light & dusty windshield with inspection stickers
 *
 * Preserves ALL existing rig & VR interaction anchors:
 *  - SteeringWheelPivot : (0.33, 1.04, -0.84)
 *  - GearShifterPivot   : (0.04, 0.58, -0.78)  (knob tip at y ≈ 0.87)
 *  - DoorHandlePivot    : (0.65, 0.92, -0.68)
 *  - RadioDeckAnchor    : (-0.02, 0.95, -0.975)
 *  - SnorkelAssembly    : toggleable 3D intake along left A-pillar
 *  - WiperLPivot / WiperRPivot : aligned strictly to windshield plane (-0.45 rad)
 *  - WheelSteerFL / WheelSteerFR + WheelFL / WheelFR / WheelRL / WheelRR
 *  - PedalClutchPivot / PedalBrakePivot / PedalGasPivot / IgnitionKeyPivot
 *  - MascotPivot (bobbing dashboard Daruma)
 *  - Cargo Bed floor strictly at y = 0.640, center z = 0.78, inner width = 1.36m (exact match for cargoBed3D.js)
 */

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

/**
 * Builds a realistic 12-inch dished steel wheel + knobby 145R12 off-road Kei truck tire.
 * Returns { steerPivot, spinPivot } so front wheels can steer left/right while rolling!
 */
function buildDetailedWheel(isLeft, tex, mats) {
  const steerPivot = new THREE.Group();
  const spinPivot = new THREE.Group();
  steerPivot.add(spinPivot);

  const sideSign = isLeft ? -1 : 1;

  // 1. Muddy knobby tire carcass (textured tread wrap + sidewall shoulders)
  const treadMat = new THREE.MeshStandardMaterial({
    map: tex.tires.treadMap,
    normalMap: tex.tires.treadNormal,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: tex.tires.treadRough,
    roughness: 0.9,
    metalness: 0.03,
  });
  treadMat.map.repeat.set(3, 1);
  treadMat.normalMap.repeat.set(3, 1);

  const sidewallMat = new THREE.MeshStandardMaterial({
    map: tex.tires.sidewallMap,
    roughness: 0.88,
    metalness: 0.04,
  });

  // Main outer tire tread barrel (open-ended so the dished 12-inch steel rim sits cleanly inside!)
  const tireGeo = new THREE.CylinderGeometry(0.282, 0.282, 0.155, 32, 1, true);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, treadMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  spinPivot.add(tire);

  // Annular tire sidewall rings (r = 0.166..0.282) leaving center completely open for the steel wheel!
  const sideRingFlat = new THREE.RingGeometry(0.166, 0.282, 32);
  const sidewallMatDS = new THREE.MeshStandardMaterial({
    map: tex.tires.sidewallMap,
    roughness: 0.88,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  for (const sx of [-0.077, 0.077]) {
    const sw = new THREE.Mesh(sideRingFlat, sidewallMatDS);
    sw.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    sw.position.x = sx;
    spinPivot.add(sw);
  }

  // Rounded shoulder rings for authentic inflated balloon tire sidewall profile
  const shoulderGeo = new THREE.TorusGeometry(0.236, 0.044, 12, 32);
  shoulderGeo.rotateY(Math.PI / 2);
  for (const sx of [-0.048, 0.048]) {
    const ring = new THREE.Mesh(shoulderGeo, sidewallMat);
    ring.position.x = sx;
    spinPivot.add(ring);
  }

  // Sculpted shoulder tread blocks along outer circumference
  const lugGeo = new THREE.BoxGeometry(0.154, 0.018, 0.034);
  for (let i = 0; i < 20; i++) {
    const ang = (i / 20) * Math.PI * 2;
    const lug = new THREE.Mesh(lugGeo, mats.tireRubber);
    lug.position.set(0, Math.cos(ang) * 0.282, Math.sin(ang) * 0.282);
    lug.rotation.x = ang;
    spinPivot.add(lug);
  }

  // 2. Sculpted 12-inch Dished Steel Rim (LatheGeometry facing outward along sideSign * X!)
  const rimPts = [
    new THREE.Vector2(0.01, -0.072),
    new THREE.Vector2(0.168, -0.072),
    new THREE.Vector2(0.176, -0.055),
    new THREE.Vector2(0.176, 0.068),
    new THREE.Vector2(0.168, 0.082), // crisp steel outer lip
    new THREE.Vector2(0.146, 0.076),
    new THREE.Vector2(0.118, 0.044), // recessed steel dish bowl
    new THREE.Vector2(0.082, 0.056),
    new THREE.Vector2(0.052, 0.066),
    new THREE.Vector2(0.01, 0.066),
  ];
  const dishGeo = new THREE.LatheGeometry(rimPts, 24);
  dishGeo.rotateZ(sideSign > 0 ? -Math.PI / 2 : Math.PI / 2);
  const dish = new THREE.Mesh(dishGeo, mats.steelRim);
  spinPivot.add(dish);

  // 6 ventilation slots around the steel rim face (dark recessed cutouts)
  const ventGeo = new THREE.CylinderGeometry(0.017, 0.017, 0.014, 10);
  ventGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const vent = new THREE.Mesh(ventGeo, mats.chassisDark);
    vent.position.set(sideSign * 0.056, Math.cos(ang) * 0.118, Math.sin(ang) * 0.118);
    spinPivot.add(vent);
  }

  // Rusty center hub cap + 4 chrome lug nuts
  const hubGeo = new THREE.CylinderGeometry(0.040, 0.046, 0.030, 14);
  hubGeo.rotateZ(Math.PI / 2);
  const hub = new THREE.Mesh(hubGeo, mats.rustMetal);
  hub.position.x = sideSign * 0.070;
  spinPivot.add(hub);

  const nutGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.024, 6);
  nutGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const nut = new THREE.Mesh(nutGeo, mats.chrome);
    nut.position.set(sideSign * 0.072, Math.cos(ang) * 0.066, Math.sin(ang) * 0.066);
    spinPivot.add(nut);
  }

  return { steerPivot, spinPivot };
}

/**
 * Builds an authentic hollow door lower panel with front wheel-arch cutout (left/right side).
 */
function buildCabSideDoorMesh(sideSign, paintMat, interiorDoorMat, rubberMat, mats) {
  const group = new THREE.Group();

  // Outer door & front cab lower side profile in (z, y) coordinates -> extruded along X thickness!
  // Z ranges from -1.44 (front corner) to -0.18 (B-pillar rear edge)
  // Front wheel sits at z = -0.95, y = 0.285, radius = 0.285 -> wheel arch radius = 0.345 centered at (-0.95, 0.30)!
  const archCx = -0.95;
  const archCy = 0.30;
  const archR = 0.345;
  const s = new THREE.Shape();
  // Start at rear bottom of cab side (z=-0.18, y=0.45)
  s.moveTo(-0.18, 0.45);
  // Go forward along rocker sill to rear of wheel arch
  s.lineTo(archCx + archR, 0.45);
  // Arc up and over the front wheel well!
  s.absarc(archCx, archCy, archR, Math.asin((0.45 - archCy) / archR), Math.PI - Math.asin((0.45 - archCy) / archR), false);
  // Front lower corner behind bumper
  s.lineTo(-1.44, 0.45);
  // Front edge up to beltline / cowl corner
  s.lineTo(-1.42, 0.90);
  s.lineTo(-1.35, 1.11);
  // Window sill beltline back to B-pillar
  s.lineTo(-0.18, 1.11);
  s.closePath();

  const panelGeo = new THREE.ExtrudeGeometry(s, {
    depth: 0.055,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.012,
    bevelThickness: 0.012,
  });
  // ExtrudeGeometry builds in XY plane (where our X=z, Y=y) extruded along +Z.
  // Rotate Y by +PI/2 so shape X->-Z? Let's map carefully:
  // rotateY(-PI/2): local (x, y, z) -> world (-z, y, x). Wait:
  // For Three.js rotateY(-PI/2): x' = -z, z' = x.
  // Let's verify: if shape X is our desired world Z (negative values -1.44..-0.18), then z' = x gives world Z = -1.44..-0.18!
  // And x' = -z gives thickness along X!
  panelGeo.rotateY(-Math.PI / 2);
  const doorOuter = new THREE.Mesh(panelGeo, paintMat);
  doorOuter.position.x = sideSign > 0 ? 0.725 : -0.67;
  doorOuter.castShadow = true;
  doorOuter.receiveShadow = true;
  group.add(doorOuter);

  // Sculpted horizontal body crease line along door exterior
  const crease = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.022, 0.94), mats.paintShadow);
  crease.position.set(sideSign * 0.735, 0.80, -0.78);
  group.add(crease);

  // Door seam gap dark lines (vertical front/rear door shut lines)
  const seamRear = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.64, 0.012), mats.rubber);
  seamRear.position.set(sideSign * 0.734, 0.78, -0.25);
  group.add(seamRear);

  // Recessed black outer door pull handle + chrome keyhole
  const outerRecess = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.062, 0.135), mats.chassisDark);
  outerRecess.position.set(sideSign * 0.734, 0.93, -0.37);
  const outerHandle = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 0.115), mats.plastic);
  outerHandle.position.set(sideSign * 0.742, 0.93, -0.37);
  const keyHole = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 10), mats.chrome);
  keyHole.rotation.z = Math.PI / 2;
  keyHole.position.set(sideSign * 0.738, 0.875, -0.34);
  group.add(outerRecess, outerHandle, keyHole);

  // Black rubber wheel-arch inner liner (blocks seeing through cab floor around wheel!)
  const archLinerGeo = new THREE.CylinderGeometry(archR + 0.01, archR + 0.01, 0.24, 20, 1, true, 0, Math.PI);
  archLinerGeo.rotateZ(Math.PI / 2);
  archLinerGeo.rotateX(Math.PI / 2);
  const archLiner = new THREE.Mesh(archLinerGeo, mats.chassisDark);
  archLiner.position.set(sideSign * 0.59, archCy, archCx);
  group.add(archLiner);

  // --- Interior Door Trim Card (below exposed white-painted steel upper sill, authentic Kei truck!) ---
  const card = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.44, 0.86), interiorDoorMat);
  card.position.set(sideSign * 0.658, 0.79, -0.68);
  group.add(card);

  // Exposed white painted upper door metal shoulder (clearly visible inside cab!)
  const upperSill = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.095, 0.94), paintMat);
  upperSill.position.set(sideSign * 0.665, 1.055, -0.72);
  group.add(upperSill);

  // Black window-sill rubber weatherstrip seal
  const sillStrip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.022, 1.02), rubberMat);
  sillStrip.position.set(sideSign * 0.685, 1.112, -0.76);
  group.add(sillStrip);

  // Interior diagonal Door Pull Grip (Armrest grab bar)
  const gripCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(sideSign * 0.642, 0.72, -0.52),
    new THREE.Vector3(sideSign * 0.612, 0.75, -0.60),
    new THREE.Vector3(sideSign * 0.612, 0.79, -0.72),
    new THREE.Vector3(sideSign * 0.642, 0.80, -0.78),
  ]);
  const pullGrip = new THREE.Mesh(new THREE.TubeGeometry(gripCurve, 12, 0.015, 8, false), mats.plastic);
  group.add(pullGrip);

  // Classic Manual Window Crank Handle (クルクル手回しハンドル!)
  const crankBase = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.022, 10), mats.plastic);
  crankBase.rotation.z = Math.PI / 2;
  crankBase.position.set(sideSign * 0.638, 0.85, -0.84);
  const crankArm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.088, 0.016), mats.plastic);
  crankArm.position.set(sideSign * 0.628, 0.815, -0.86);
  crankArm.rotation.x = 0.42;
  const crankKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.010, 0.032, 10), mats.dashDark);
  crankKnob.rotation.z = Math.PI / 2;
  crankKnob.position.set(sideSign * 0.612, 0.778, -0.88);
  group.add(crankBase, crankArm, crankKnob);

  // Door Lock Pin on upper sill near rear
  const lockPin = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.032, 8), mats.plastic);
  lockPin.position.set(sideSign * 0.662, 1.12, -0.32);
  group.add(lockPin);

  // --- Door Window Upper Sash Frame (White outer + Black rubber inner trim) + Smoke Rain Visor ---
  // Sloped front A-pillar bar matching exact windshield endpoints:
  // Bottom: (sideSign * 0.695, 1.11, -1.35) -> Top: (sideSign * 0.655, 1.72, -1.06)
  const aBottom = new THREE.Vector3(sideSign * 0.692, 1.10, -1.355);
  const aTop = new THREE.Vector3(sideSign * 0.655, 1.725, -1.065);
  const aDir = new THREE.Vector3().subVectors(aTop, aBottom);
  const aLen = aDir.length();
  const aMid = new THREE.Vector3().addVectors(aBottom, aTop).multiplyScalar(0.5);

  const aPillarOuter = new THREE.Mesh(new THREE.BoxGeometry(0.068, aLen, 0.072), paintMat);
  aPillarOuter.position.copy(aMid);
  aPillarOuter.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aDir.clone().normalize());
  aPillarOuter.castShadow = true;
  group.add(aPillarOuter);

  // Interior A-pillar trim strip (matte charcoal facing into cab)
  const aPillarInner = new THREE.Mesh(new THREE.BoxGeometry(0.038, aLen * 0.96, 0.056), mats.dashDark);
  aPillarInner.position.copy(aMid).add(new THREE.Vector3(-sideSign * 0.018, 0, 0.012));
  aPillarInner.quaternion.copy(aPillarOuter.quaternion);
  group.add(aPillarInner);

  // Roof side rail connecting A-pillar top to B-pillar top
  const roofRail = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.058, 0.92), paintMat);
  roofRail.position.set(sideSign * 0.662, 1.725, -0.61);
  roofRail.castShadow = true;
  group.add(roofRail);

  // Black rubber upper window seal
  const upperRubber = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.028, 0.88), rubberMat);
  upperRubber.position.set(sideSign * 0.668, 1.69, -0.61);
  group.add(upperRubber);

  // Translucent smoked plastic Door Rain Visor (iconic Japanese Kei truck accessory!)
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: '#17191d',
    roughness: 0.14,
    metalness: 0.05,
    transparent: true,
    opacity: 0.42,
  });
  const visorTop = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.068, 0.78), visorMat);
  visorTop.position.set(sideSign * 0.715, 1.665, -0.66);
  visorTop.rotation.z = sideSign * 0.28;
  group.add(visorTop);

  // Subtle side door window glass (partially rolled down slightly for realistic reflection!)
  const sideGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.52), mats.sideGlass);
  sideGlass.position.set(sideSign * 0.692, 1.38, -0.66);
  sideGlass.rotation.y = sideSign > 0 ? Math.PI / 2 : -Math.PI / 2;
  group.add(sideGlass);

  // --- Realistic Compact Side Mirror on Corner Triangle Gusset ---
  const gusset = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.14), mats.plastic);
  gusset.position.set(sideSign * 0.70, 1.17, -1.24);
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.13, 8), mats.plastic);
  stalk.rotation.z = Math.PI / 2 - sideSign * 0.25;
  stalk.position.set(sideSign * 0.76, 1.18, -1.22);
  const mirrorHead = new THREE.Group();
  mirrorHead.position.set(sideSign * 0.835, 1.24, -1.20);
  mirrorHead.rotation.y = sideSign * -0.18; // Angled slightly toward driver!
  const housingShape = createRoundedRectShape(0.115, 0.165, 0.022);
  const housingGeo = new THREE.ExtrudeGeometry(housingShape, {
    depth: 0.042,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.008,
    bevelThickness: 0.008,
  });
  housingGeo.center();
  const mHousing = new THREE.Mesh(housingGeo, mats.plastic);
  mHousing.castShadow = true;
  const mGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.098, 0.148), mats.mirrorReflect);
  mGlass.position.z = 0.030;
  mirrorHead.add(mHousing, mGlass);
  group.add(gusset, stalk, mirrorHead);

  return group;
}

export function buildHighDetailKeiTruck() {
  const root = new THREE.Group();
  root.name = 'HighDetailKeiTruck';

  const tex = getKeiTruckTextureSuite();

  // --- Realistic PBR Material Palette ---
  const paintMat = new THREE.MeshPhysicalMaterial({
    map: tex.paint.map,
    normalMap: tex.paint.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: tex.paint.roughnessMap,
    roughness: 0.65,
    metalness: 0.14,
    clearcoat: 0.42,
    clearcoatRoughness: 0.36,
    envMapIntensity: 1.25,
  });

  const paintShadow = new THREE.MeshStandardMaterial({
    color: '#9c988d',
    roughness: 0.68,
    metalness: 0.15,
  });

  const bedSteelMat = new THREE.MeshStandardMaterial({
    map: tex.bed.map,
    normalMap: tex.bed.normalMap,
    normalScale: new THREE.Vector2(1.5, 1.5),
    roughnessMap: tex.bed.roughnessMap,
    roughness: 0.82,
    metalness: 0.34,
  });

  const tailgateMat = new THREE.MeshStandardMaterial({
    map: tex.tailgateMap,
    normalMap: tex.paint.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.68,
    metalness: 0.14,
  });

  const plasticMat = new THREE.MeshStandardMaterial({
    map: tex.plastic.map,
    normalMap: tex.plastic.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughnessMap: tex.plastic.roughnessMap,
    roughness: 0.82,
    metalness: 0.08,
  });

  const rubberMat = new THREE.MeshStandardMaterial({
    color: '#181a1e',
    roughness: 0.90,
    metalness: 0.03,
  });

  const chassisDarkMat = new THREE.MeshStandardMaterial({
    color: '#1a1c20',
    roughness: 0.86,
    metalness: 0.42,
  });

  const rustMetalMat = new THREE.MeshStandardMaterial({
    color: '#6e4228',
    roughness: 0.88,
    metalness: 0.48,
  });

  const steelRimMat = new THREE.MeshStandardMaterial({
    color: '#b7bec6',
    roughness: 0.44,
    metalness: 0.68,
    normalMap: tex.paint.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    side: THREE.DoubleSide,
  });

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: '#d4dae2',
    roughness: 0.18,
    metalness: 0.92,
    envMapIntensity: 1.85,
  });

  const mirrorReflectMat = new THREE.MeshPhysicalMaterial({
    color: '#bdd4e6',
    roughness: 0.05,
    metalness: 0.96,
    envMapIntensity: 2.4,
  });

  const dashMat = new THREE.MeshStandardMaterial({
    map: tex.dash.map,
    normalMap: tex.dash.normalMap,
    normalScale: new THREE.Vector2(0.95, 0.95),
    roughnessMap: tex.dash.roughnessMap,
    roughness: 0.85,
    metalness: 0.04,
  });

  const dashDarkMat = new THREE.MeshStandardMaterial({
    color: '#22262c',
    normalMap: tex.dash.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.82,
    metalness: 0.05,
  });

  const consoleMat = new THREE.MeshStandardMaterial({
    map: tex.consoleMap,
    roughness: 0.62,
    metalness: 0.12,
  });

  const doorCardMat = new THREE.MeshStandardMaterial({
    map: tex.doorCardMap,
    normalMap: tex.dash.normalMap,
    normalScale: new THREE.Vector2(0.7, 0.7),
    roughness: 0.80,
    metalness: 0.05,
  });

  const seatDriverMat = new THREE.MeshStandardMaterial({
    map: tex.seatClean.map,
    normalMap: tex.seatClean.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: tex.seatClean.roughnessMap,
    roughness: 0.86,
    metalness: 0.02,
  });

  const seatPassMat = new THREE.MeshStandardMaterial({
    map: tex.seatPatched.map,
    normalMap: tex.seatPatched.normalMap,
    normalScale: new THREE.Vector2(1.0, 1.0),
    roughnessMap: tex.seatPatched.roughnessMap,
    roughness: 0.84,
    metalness: 0.04,
  });

  const floorMat = new THREE.MeshStandardMaterial({
    map: tex.mat.map,
    normalMap: tex.mat.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughnessMap: tex.mat.roughnessMap,
    roughness: 0.88,
    metalness: 0.04,
  });

  const headlinerMat = new THREE.MeshStandardMaterial({
    map: tex.headliner.map,
    normalMap: tex.headliner.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.94,
    metalness: 0.0,
  });

  const windshieldMat = new THREE.MeshPhysicalMaterial({
    map: tex.windshieldMap,
    transparent: true,
    opacity: 0.96,
    roughness: 0.08,
    metalness: 0.06,
    clearcoat: 0.9,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const sideGlassMat = new THREE.MeshPhysicalMaterial({
    color: '#9fc0d4',
    roughness: 0.07,
    metalness: 0.08,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const headlightLensMat = new THREE.MeshStandardMaterial({
    map: tex.headlightLensMap,
    emissiveMap: tex.headlightLensMap,
    color: '#e6e2d5',
    emissive: '#ffeec2',
    emissiveIntensity: 0.18,
    roughness: 0.14,
    metalness: 0.12,
  });

  const tailRedMat = new THREE.MeshStandardMaterial({
    map: tex.tailRedMap,
    color: '#dc2626',
    emissive: '#ef4444',
    emissiveIntensity: 0.55,
    roughness: 0.22,
  });

  const tailAmberMat = new THREE.MeshStandardMaterial({
    map: tex.tailAmberMap,
    color: '#f59e0b',
    emissive: '#d97706',
    emissiveIntensity: 0.28,
    roughness: 0.25,
  });

  const tailWhiteMat = new THREE.MeshStandardMaterial({
    map: tex.tailWhiteMap,
    color: '#e2e8f0',
    emissive: '#f8fafc',
    emissiveIntensity: 0.06,
    roughness: 0.22,
  });

  const mats = {
    paint: paintMat,
    paintShadow,
    plastic: plasticMat,
    rubber: rubberMat,
    tireRubber: rubberMat,
    chassisDark: chassisDarkMat,
    rustMetal: rustMetalMat,
    steelRim: steelRimMat,
    chrome: chromeMat,
    mirrorReflect: mirrorReflectMat,
    dashDark: dashDarkMat,
    sideGlass: sideGlassMat,
  };

  // =========================================================================
  // 1. UNDERBODY LADDER CHASSIS, LEAF SPRINGS, AXLES, FUEL TANK & MUFFLER
  // =========================================================================
  for (const fx of [-0.36, 0.36]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.11, 2.98), chassisDarkMat);
    rail.position.set(fx, 0.41, 0.12);
    rail.castShadow = true;
    root.add(rail);

    // Authentic curved Rear Leaf Spring pack (板バネ — tucked cleanly inside mudflap!)
    const leafCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(fx * 1.02, 0.41, 0.56),
      new THREE.Vector3(fx * 1.02, 0.30, 0.98),
      new THREE.Vector3(fx * 1.02, 0.41, 1.31),
    ]);
    const leafPack = new THREE.Mesh(new THREE.TubeGeometry(leafCurve, 14, 0.020, 6, false), rustMetalMat);
    leafPack.scale.set(1.15, 0.62, 1.0);
    root.add(leafPack);

    // Rear angled hydraulic shock absorber
    const shockCurve = new THREE.LineCurve3(
      new THREE.Vector3(fx * 1.02, 0.29, 0.96),
      new THREE.Vector3(fx * 0.85, 0.54, 0.82)
    );
    const shock = new THREE.Mesh(new THREE.TubeGeometry(shockCurve, 4, 0.020, 8, false), chassisDarkMat);
    root.add(shock);
  }
  for (const cz of [-1.20, -0.25, 0.55, 1.50]) {
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.075, 0.08), chassisDarkMat);
    cross.position.set(0, 0.41, cz);
    root.add(cross);
  }

  // Front & Rear Solid Axles + Rear Differential Pumpkin + Driveshaft
  for (const az of [-0.95, 0.98]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 1.24, 12), chassisDarkMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.285, az);
    root.add(axle);
  }
  const diff = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), rustMetalMat);
  diff.position.set(0.04, 0.29, 0.98);
  root.add(diff);

  const propShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1.15, 10), chassisDarkMat);
  propShaft.rotation.x = Math.PI / 2 - 0.08;
  propShaft.position.set(0.02, 0.34, 0.38);
  root.add(propShaft);

  // Under-bed Battery Box (left side) & Fuel Tank (right side) — iconic Kei truck side silhouette!
  const battBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.20, 0.26), plasticMat);
  battBox.position.set(-0.52, 0.44, 0.14);
  const battStrap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.04), chromeMat);
  battStrap.position.set(-0.52, 0.54, 0.14);
  root.add(battBox, battStrap);

  const fuelTank = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.20, 0.56), chassisDarkMat);
  fuelTank.position.set(0.50, 0.44, 0.26);
  const fuelNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.18, 8), plasticMat);
  fuelNeck.rotation.z = -0.5;
  fuelNeck.position.set(0.62, 0.52, 0.10);
  root.add(fuelTank, fuelNeck);

  // Underslung Spare Tire mounted horizontally beneath rear cargo bed!
  const spareTire = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.068, 10, 20), rubberMat);
  spareTire.rotation.x = Math.PI / 2;
  spareTire.position.set(-0.08, 0.36, 1.28);
  root.add(spareTire);

  // Rusty Exhaust Muffler & Curved Tailpipe (tucked cleanly inside rear mudflap!)
  const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.44, 14), rustMetalMat);
  muffler.rotation.x = Math.PI / 2;
  muffler.position.set(0.24, 0.28, 1.24);
  const tailPipeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.24, 0.28, 1.46),
    new THREE.Vector3(0.28, 0.26, 1.58),
    new THREE.Vector3(0.30, 0.24, 1.68),
  ]);
  const tailPipe = new THREE.Mesh(new THREE.TubeGeometry(tailPipeCurve, 8, 0.022, 8, false), rustMetalMat);
  root.add(muffler, tailPipe);

  // =========================================================================
  // 2. HOLLOW CAB-OVER SHELL (Sloped Front Fascia — ZERO clipping into Dash!)
  // =========================================================================
  // Front nose shell profile in (Z, Y) plane -> extruded laterally across width X = -0.71..+0.71!
  // Keeps interior cabin space (z > -1.33) 100% open and hollow for the real dashboard!
  const noseProfile = new THREE.Shape();
  noseProfile.moveTo(-1.42, 0.46); // behind bumper bottom
  noseProfile.lineTo(-1.54, 0.50); // lower front lip above bumper
  noseProfile.lineTo(-1.545, 0.84); // upright headlight face
  noseProfile.quadraticCurveTo(-1.54, 0.98, -1.46, 1.07); // curved upper nose shoulder
  noseProfile.lineTo(-1.35, 1.12); // windshield cowl lip
  noseProfile.lineTo(-1.33, 1.04); // inner firewall top
  noseProfile.lineTo(-1.37, 0.46); // inner firewall bottom
  noseProfile.closePath();

  const noseGeo = new THREE.ExtrudeGeometry(noseProfile, {
    depth: 1.38,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.022,
    bevelThickness: 0.028,
  });
  // RotateY(-PI/2): shape X -> world Z, extrude Z (0..1.38) -> world X (0..-1.38), so shift X by +0.69!
  noseGeo.rotateY(-Math.PI / 2);
  const frontNose = new THREE.Mesh(noseGeo, paintMat);
  frontNose.position.x = 0.69;
  frontNose.castShadow = true;
  frontNose.receiveShadow = true;
  root.add(frontNose);

  // Subtle recessed front service hood panel seam lines + badge
  const frontSeamBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.24, 0.008), paintShadow);
  frontSeamBox.position.set(0, 0.72, -1.564);
  const frontCenterPanel = new THREE.Mesh(new THREE.BoxGeometry(0.635, 0.215, 0.014), paintMat);
  frontCenterPanel.position.set(0, 0.72, -1.565);
  root.add(frontSeamBox, frontCenterPanel);

  // Front chrome Kei emblem (subtle stylized diamond/K badge)
  const badgePlate = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.015), chromeMat);
  badgePlate.position.set(0, 0.94, -1.545);
  root.add(badgePlate);

  // Recessed Black Headlight Housings + Fluted Clear Glass Lenses + Corner Amber Signals!
  const headlightLenses = [];
  for (const sx of [-1, 1]) {
    // Deep matte-black headlamp bucket bezel
    const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.175, 0.045), plasticMat);
    bezel.position.set(sx * 0.54, 0.76, -1.555);
    root.add(bezel);

    // Fluted glass headlamp lens (exact alignment — used by main.js headlights toggle!)
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.145, 0.025), headlightLensMat);
    lens.position.set(sx * 0.505, 0.76, -1.572);
    lens.name = sx < 0 ? 'HeadlightLensL' : 'HeadlightLensR';
    root.add(lens);
    headlightLenses.push(lens);

    // Vertical Amber Corner Turn Signal Lens wrapping outer edge!
    const cornerSig = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.145, 0.058), tailAmberMat);
    cornerSig.position.set(sx * 0.648, 0.76, -1.555);
    root.add(cornerSig);
  }

  // Wrap-Around Sculpted Matte-Black Plastic Front Bumper (with lower intake & amber marker lights)
  const bumperShape = createRoundedRectShape(1.48, 0.24, 0.045);
  const bumperGeo = new THREE.ExtrudeGeometry(bumperShape, {
    depth: 0.16,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.022,
    bevelThickness: 0.022,
  });
  bumperGeo.center();
  const frontBumper = new THREE.Mesh(bumperGeo, plasticMat);
  frontBumper.position.set(0, 0.41, -1.53);
  frontBumper.castShadow = true;
  frontBumper.receiveShadow = true;
  root.add(frontBumper);

  // Bumper center lower radiator cooling recess + horizontal slats
  const intakeRecess = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.10, 0.03), chassisDarkMat);
  intakeRecess.position.set(0, 0.36, -1.622);
  root.add(intakeRecess);
  for (const sy of [0.335, 0.365, 0.39]) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.012, 0.035), plasticMat);
    slat.position.set(0, sy, -1.624);
    root.add(slat);
  }
  // Bumper amber marker/turn lamps
  for (const sx of [-1, 1]) {
    const bLamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.045, 0.025), tailAmberMat);
    bLamp.position.set(sx * 0.50, 0.47, -1.625);
    root.add(bLamp);
  }
  // Steel front tow hook peeking below bumper
  const towHook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.009, 6, 12), rustMetalMat);
  towHook.position.set(0.32, 0.27, -1.55);
  root.add(towHook);

  // Weathered Yellow Japanese Kei License Plates (Front left-of-center & Rear under tailgate!)
  const plateMat = new THREE.MeshStandardMaterial({ map: tex.plateMap, roughness: 0.42, metalness: 0.20 });
  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.014), plateMat);
  frontPlate.position.set(-0.24, 0.40, -1.638);
  root.add(frontPlate);
  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.014), plateMat);
  rearPlate.position.set(0.20, 0.45, 1.705);
  root.add(rearPlate);

  // Left & Right Cab Doors (with wheel-arch cutouts, window frames, visors, mirrors & interior cards!)
  root.add(buildCabSideDoorMesh(-1, paintMat, doorCardMat, rubberMat, mats));
  root.add(buildCabSideDoorMesh(1, paintMat, doorCardMat, rubberMat, mats));

  // Radio whip antenna mounted along Driver (Right) A-pillar!
  const antBase = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.045, 0.028), plasticMat);
  antBase.position.set(0.735, 1.24, -1.27);
  const antRod = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.0045, 0.62, 6), chromeMat);
  antRod.position.set(0.75, 1.54, -1.14);
  antRod.rotation.x = 0.44;
  antRod.rotation.z = -0.05;
  root.add(antBase, antRod);

  // Cab Floor Pan & Inner Engine Hump + Rear Cab Bulkhead Wall
  const cabFloor = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.07, 1.22), chassisDarkMat);
  cabFloor.position.set(0, 0.46, -0.78);
  root.add(cabFloor);

  // Ribbed muddy rubber floor mats in driver & passenger footwells!
  for (const fx of [-0.36, 0.34]) {
    const fMat = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.56), floorMat);
    fMat.rotation.x = -Math.PI / 2;
    fMat.position.set(fx, 0.502, -0.96);
    root.add(fMat);
  }

  // Center under-seat engine cover tunnel (authentic Cab-Over Kei truck!)
  const engineTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.68), dashDarkMat);
  engineTunnel.position.set(0.01, 0.56, -0.58);
  root.add(engineTunnel);

  // Rear Cab Bulkhead (corrugated steel outside, charcoal trim inside) + B-pillars + Rear Window
  const rearWallOuter = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.68, 0.045), bedSteelMat);
  rearWallOuter.position.set(0, 0.84, -0.155);
  rearWallOuter.castShadow = true;
  const rearWallInner = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.66, 0.03), dashDarkMat);
  rearWallInner.position.set(0, 0.84, -0.185);
  root.add(rearWallOuter, rearWallInner);

  for (const sx of [-1, 1]) {
    const bPillar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.62, 0.10), paintMat);
    bPillar.position.set(sx * 0.665, 1.44, -0.175);
    bPillar.castShadow = true;
    root.add(bPillar);
  }
  const rearHeader = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.09, 0.10), paintMat);
  rearHeader.position.set(0, 1.71, -0.175);
  root.add(rearHeader);

  // Rear window rubber gasket + glass (clear sightline for rearview & bed!)
  const rearWinTop = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.032, 0.05), rubberMat);
  rearWinTop.position.set(0, 1.655, -0.175);
  const rearWinBot = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.032, 0.05), rubberMat);
  rearWinBot.position.set(0, 1.19, -0.175);
  const rearWindowGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.20, 0.45), sideGlassMat);
  rearWindowGlass.position.set(0, 1.42, -0.175);
  rearWindowGlass.rotation.y = Math.PI;
  root.add(rearWinTop, rearWinBot, rearWindowGlass);

  // Cab Roof (Beveled painted exterior crown + Rain drip rails + Felt interior Headliner!)
  const roofShape = createRoundedRectShape(1.36, 0.94, 0.08);
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: 0.032,
    bevelThickness: 0.024,
  });
  roofGeo.rotateX(Math.PI / 2);
  roofGeo.center();
  const roof = new THREE.Mesh(roofGeo, paintMat);
  roof.position.set(0, 1.76, -0.60);
  roof.castShadow = true;
  roof.receiveShadow = true;
  root.add(roof);

  // Interior Felt Headliner panel
  const headliner = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.88), headlinerMat);
  headliner.rotation.x = Math.PI / 2;
  headliner.position.set(0, 1.718, -0.60);
  root.add(headliner);

  // Front Roof Header Trim & Dual Sun Visors & Interior Rearview Mirror + Dome Light!
  const frontHeaderInner = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.055, 0.08), headlinerMat);
  frontHeaderInner.position.set(0, 1.715, -1.03);
  root.add(frontHeaderInner);

  for (const [vx, tilt] of [[-0.34, 0.06], [0.34, 0.16]]) {
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.018, 0.14), headlinerMat);
    visor.position.set(vx, 1.695, -0.94);
    visor.rotation.x = tilt;
    const visorArm = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.08, 6), chromeMat);
    visorArm.rotation.z = Math.PI / 2;
    visorArm.position.set(vx + (vx > 0 ? 0.18 : -0.18), 1.705, -0.99);
    root.add(visor, visorArm);
  }

  // Interior Rearview Mirror (high enough to never block forward road view, crisp frame!)
  const rvGroup = new THREE.Group();
  rvGroup.position.set(0.0, 1.635, -0.985);
  const rvMount = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.045), plasticMat);
  rvMount.position.set(0, 0.075, -0.02);
  const rvStalk = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.008, 0.085, 8), plasticMat);
  rvStalk.position.set(0, 0.04, -0.01);
  rvStalk.rotation.x = -0.25;
  const rvFrame = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.058, 0.022), plasticMat);
  const rvGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.194, 0.046), mirrorReflectMat);
  rvGlass.position.z = 0.012;
  rvGroup.add(rvMount, rvStalk, rvFrame, rvGlass);
  root.add(rvGroup);

  // Interior Ceiling Dome Light
  const domeBase = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.02, 0.07), plasticMat);
  domeBase.position.set(0, 1.71, -0.66);
  const domeLens = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.014, 0.048),
    new THREE.MeshStandardMaterial({ color: '#fef3c7', emissive: '#fde68a', emissiveIntensity: 0.35 })
  );
  domeLens.position.set(0, 1.702, -0.66);
  root.add(domeBase, domeLens);

  // Exact-Fit Windshield Plane + Black Rubber Perimeter Weatherstrip!
  // Spans bottom (y=1.11, z=-1.355) to top (y=1.72, z=-1.065) -> positive rotation.x rakes top backward (+Z) flush with A-pillars!
  const wsTilt = Math.atan2(0.29, 0.61); // +0.4437 rad
  const windshield = new THREE.Mesh(new THREE.PlaneGeometry(1.31, 0.665), windshieldMat);
  windshield.position.set(0, 1.415, -1.210);
  windshield.rotation.x = wsTilt;
  root.add(windshield);

  // Top & Bottom Black Windshield Rubber Weatherstripping seals
  const wsSealBot = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.032, 0.042), rubberMat);
  wsSealBot.position.set(0, 1.115, -1.355);
  const wsSealTop = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.032, 0.042), rubberMat);
  wsSealTop.position.set(0, 1.72, -1.065);
  root.add(wsSealBot, wsSealTop);

  // Dual Windshield Wipers mounted ON the exact windshield slope plane (zero glass clipping!)
  const wiperPlane = new THREE.Group();
  wiperPlane.position.set(0, 1.128, -1.364);
  wiperPlane.rotation.x = wsTilt;
  root.add(wiperPlane);

  for (const [name, wx] of [['WiperLPivot', -0.34], ['WiperRPivot', 0.22]]) {
    const wp = new THREE.Group();
    wp.name = name;
    wp.position.set(wx, 0, -0.012);
    // Base nut cap
    const baseCap = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.018, 8), plasticMat);
    baseCap.rotation.x = Math.PI / 2;
    // Lower arm + angled upper blade carrier + rubber squeegee
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.36, 0.010), plasticMat);
    arm.position.set(0, 0.18, -0.008);
    const bladeCarrier = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.34, 0.014), chassisDarkMat);
    bladeCarrier.position.set(0.016, 0.29, -0.004);
    const rubberEdge = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.35, 0.008), rubberMat);
    rubberEdge.position.set(0.016, 0.29, 0.004);
    wp.add(baseCap, arm, bladeCarrier, rubberEdge);
    wiperPlane.add(wp);
  }

  // =========================================================================
  // 3. DETAILED 1990s KEI TRUCK INTERIOR (Dashboard, Cluster, Wheel, Pedals, Shifter, Seats)
  // =========================================================================
  // Main Sculpted Charcoal Molded Dashboard Deck (sits cleanly inside cab at z = -1.33..-1.01!)
  const dashUpper = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.075, 0.30), dashMat);
  dashUpper.position.set(0, 1.075, -1.175);
  dashUpper.receiveShadow = true;
  root.add(dashUpper);

  // Rounded front dash fascia lip facing driver
  const dashLip = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 1.30, 12), dashMat);
  dashLip.rotation.z = Math.PI / 2;
  dashLip.position.set(0, 1.075, -1.028);
  root.add(dashLip);

  // Lower dashboard knee bolster & firewall panel
  const dashLower = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.26, 0.24), dashDarkMat);
  dashLower.position.set(0, 0.915, -1.16);
  root.add(dashLower);

  // Windshield defroster vent slots along top of dashboard
  for (const dx of [-0.34, 0.34]) {
    const defVent = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.042), chassisDarkMat);
    defVent.position.set(dx, 1.114, -1.26);
    root.add(defVent);
  }

  // --- Driver Side Molded Gauge Cluster Hood (Sleek Rounded 90s Binnacle!) ---
  const binnacleTop = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.022, 0.175), dashDarkMat);
  binnacleTop.position.set(0.32, 1.196, -1.12);
  binnacleTop.rotation.x = 0.06;
  const binnacleRimFront = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.39, 10), dashDarkMat);
  binnacleRimFront.rotation.z = Math.PI / 2;
  binnacleRimFront.position.set(0.32, 1.191, -1.035);
  const binnacleSideL = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.125, 0.175), dashDarkMat);
  binnacleSideL.position.set(0.126, 1.138, -1.12);
  const binnacleSideR = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.125, 0.175), dashDarkMat);
  binnacleSideR.position.set(0.514, 1.138, -1.12);
  const binnacleBack = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.125, 0.020), chassisDarkMat);
  binnacleBack.position.set(0.32, 1.138, -1.20);
  root.add(binnacleTop, binnacleRimFront, binnacleSideL, binnacleSideR, binnacleBack);

  // Side air vents on far left & far right of dashboard
  for (const vx of [-0.57, 0.585]) {
    const sideVent = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.068, 0.022), chassisDarkMat);
    sideVent.position.set(vx, 1.03, -1.032);
    root.add(sideVent);
    for (let ly = -0.02; ly <= 0.02; ly += 0.014) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.005, 0.026), plasticMat);
      fin.position.set(vx, 1.03 + ly, -1.03);
      root.add(fin);
    }
  }

  // --- Passenger Side Open Parcel Tray (with folded Road Map!) + Glovebox + Red Emergency Flare! ---
  const trayRim = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.022, 0.18), dashDarkMat);
  trayRim.position.set(-0.36, 1.11, -1.15);
  // Folded weathered Japanese road map sitting in passenger dash tray!
  const roadMapPaper = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.010, 0.11),
    new THREE.MeshStandardMaterial({ color: '#e7dec8', roughness: 0.92 })
  );
  roadMapPaper.position.set(-0.40, 1.124, -1.14);
  roadMapPaper.rotation.y = 0.22;
  root.add(trayRim, roadMapPaper);

  // Glovebox door + black latch handle
  const gloveDoor = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.155, 0.022), dashMat);
  gloveDoor.position.set(-0.37, 0.895, -1.035);
  const gloveLatch = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.026, 0.028), plasticMat);
  gloveLatch.position.set(-0.37, 0.945, -1.022);
  root.add(gloveDoor, gloveLatch);

  // Authentic Japanese Red Road Flare (発煙筒!) clipped inside passenger footwell!
  const flareBody = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.015, 0.145, 10),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45 })
  );
  flareBody.rotation.x = Math.PI / 2;
  flareBody.position.set(-0.62, 0.68, -1.10);
  const flareCap = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.032, 10), plasticMat);
  flareCap.rotation.x = Math.PI / 2;
  flareCap.position.set(-0.62, 0.68, -1.02);
  root.add(flareBody, flareCap);

  // --- Center Cluster Console (Vents + Red Hazard + Manual HVAC Sliders + VR-Touchable Cassette Deck!) ---
  const consoleBezel = new THREE.Mesh(new THREE.BoxGeometry(0.285, 0.305, 0.075), dashDarkMat);
  consoleBezel.position.set(-0.02, 0.955, -1.025);
  consoleBezel.rotation.x = -0.08;
  root.add(consoleBezel);

  const consoleFace = new THREE.Mesh(new THREE.PlaneGeometry(0.265, 0.285), consoleMat);
  consoleFace.position.set(-0.02, 0.955, -0.985);
  consoleFace.rotation.x = -0.08;
  root.add(consoleFace);

  // Tactile 3D Radio Deck Anchor (exact VR position: -0.02, 0.95, -0.975!)
  const radioDeck = new THREE.Group();
  radioDeck.name = 'RadioDeckAnchor';
  radioDeck.position.set(-0.02, 0.95, -0.975);
  // 3D protruding HVAC slider knobs + rotary volume knob for depth
  for (const [kx, ky] of [[-0.032, 0.042], [0.048, 0.042]]) {
    const slKnob = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.016, 0.016), plasticMat);
    slKnob.position.set(kx, ky, 0.002);
    radioDeck.add(slKnob);
  }
  const radioKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.018, 12), chromeMat);
  radioKnob.rotation.x = Math.PI / 2;
  radioKnob.position.set(0.095, -0.055, 0.004);
  const hazardBtn = new THREE.Mesh(
    new THREE.BoxGeometry(0.028, 0.032, 0.014),
    new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.35 })
  );
  hazardBtn.position.set(0.102, 0.112, 0.002);
  radioDeck.add(radioKnob, hazardBtn);
  root.add(radioDeck);

  // --- Hand-Painted Bobbing Dashboard Daruma Mascot (`MascotPivot`) ---
  const mascotPivot = new THREE.Group();
  mascotPivot.name = 'MascotPivot';
  mascotPivot.position.set(-0.02, 1.115, -1.16);
  const darumaMat = new THREE.MeshStandardMaterial({ map: tex.darumaMap, roughness: 0.42 });
  const darumaBody = new THREE.Mesh(new THREE.SphereGeometry(0.042, 16, 12), darumaMat);
  darumaBody.scale.set(1.0, 1.08, 0.96);
  darumaBody.position.y = 0.042;
  darumaBody.rotation.y = -Math.PI / 2; // Orient face toward driver/cabin (+Z)
  mascotPivot.add(darumaBody);
  root.add(mascotPivot);

  // --- Driver-Side (Right) Inner Door Latch Handle (`DoorHandlePivot` exact VR pos: 0.65, 0.92, -0.68!) ---
  const doorHandlePivot = new THREE.Group();
  doorHandlePivot.name = 'DoorHandlePivot';
  doorHandlePivot.position.set(0.65, 0.92, -0.68);
  const doorBezel = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.068, 0.135), dashDarkMat);
  const doorLever = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.095), chromeMat);
  doorLever.position.set(-0.018, 0, 0.006);
  doorHandlePivot.add(doorBezel, doorLever);
  root.add(doorHandlePivot);

  // --- Steering Column + Stalks + Ignition Key + 3-Spoke Worn Black Urethane Steering Wheel ---
  const colHousing = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.24, 14), dashDarkMat);
  colHousing.rotation.x = Math.PI / 2 + 0.42;
  colHousing.position.set(0.33, 0.99, -0.96);
  root.add(colHousing);

  // Right Turn-Signal / Headlight Stalk & Left Wiper Stalk (Japanese RHD layout!)
  const stalkR = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.13, 8), plasticMat);
  stalkR.rotation.z = Math.PI / 2 - 0.18;
  stalkR.position.set(0.415, 1.015, -0.92);
  const stalkRTip = new THREE.Mesh(new THREE.CylinderGeometry(0.010, 0.009, 0.036, 8), dashDarkMat);
  stalkRTip.rotation.z = Math.PI / 2 - 0.18;
  stalkRTip.position.set(0.478, 1.028, -0.92);

  const stalkL = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.007, 0.13, 8), plasticMat);
  stalkL.rotation.z = Math.PI / 2 + 0.18;
  stalkL.position.set(0.245, 1.015, -0.92);
  root.add(stalkR, stalkRTip, stalkL);

  // Ignition Key Cylinder & Inserted Metal Key with Hanging Keytag (`IgnitionKeyPivot`)
  const ignCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.025, 12), chromeMat);
  ignCyl.rotation.z = Math.PI / 2;
  ignCyl.position.set(0.382, 0.955, -0.94);
  root.add(ignCyl);

  const ignKeyPivot = new THREE.Group();
  ignKeyPivot.name = 'IgnitionKeyPivot';
  ignKeyPivot.position.set(0.398, 0.955, -0.94);
  const keyHead = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.024, 0.007), plasticMat);
  keyHead.position.x = 0.014;
  const keyTag = new THREE.Mesh(
    new THREE.BoxGeometry(0.006, 0.044, 0.026),
    new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.55 })
  );
  keyTag.position.set(0.026, -0.032, 0);
  ignKeyPivot.add(keyHead, keyTag);
  root.add(ignKeyPivot);

  // 3-Spoke Steering Wheel (`SteeringWheelPivot` — EXACT VR position 0.33, 1.04, -0.84!)
  const steeringPivot = new THREE.Group();
  steeringPivot.name = 'SteeringWheelPivot';
  steeringPivot.position.set(0.33, 1.04, -0.84);
  steeringPivot.rotation.x = -0.42;

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.0185, 16, 40), dashDarkMat);
  steeringPivot.add(wheelRim);

  // Molded 90s trapezoidal center horn pad
  const padShape = createRoundedRectShape(0.115, 0.088, 0.022);
  const padGeo = new THREE.ExtrudeGeometry(padShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.01,
    bevelThickness: 0.01,
  });
  padGeo.center();
  const hornPad = new THREE.Mesh(padGeo, dashDarkMat);
  hornPad.position.set(0, -0.008, 0.010);
  steeringPivot.add(hornPad);

  // Silver center horn emblem
  const wheelEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.006, 12), chromeMat);
  wheelEmblem.rotation.x = Math.PI / 2;
  wheelEmblem.position.set(0, -0.008, 0.034);
  steeringPivot.add(wheelEmblem);

  // 3 sculpted urethane spokes (left-lower, right-lower, bottom-center!)
  for (const ang of [Math.PI, 0.42, Math.PI - 0.42]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.145, 0.018), dashDarkMat);
    spoke.position.set(Math.sin(ang) * 0.088, -Math.cos(ang) * 0.088, -0.004);
    spoke.rotation.z = ang;
    steeringPivot.add(spoke);
  }
  root.add(steeringPivot);

  // --- Animated Hanging 3-Pedal Assembly (Clutch / Brake / Gas!) ---
  const pedalDefs = [
    ['PedalClutchPivot', 0.19, 0.052, 0.064],
    ['PedalBrakePivot', 0.315, 0.058, 0.064],
    ['PedalGasPivot', 0.435, 0.042, 0.095],
  ];
  for (const [pName, px, pw, ph] of pedalDefs) {
    const pPivot = new THREE.Group();
    pPivot.name = pName;
    pPivot.position.set(px, 0.80, -1.14);
    const pArm = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.17, 0.016), chassisDarkMat);
    pArm.position.set(0, -0.085, 0.02);
    pArm.rotation.x = -0.22;
    const pPad = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.016), floorMat);
    pPad.position.set(0, -0.17, 0.048);
    pPad.rotation.x = -0.35;
    pPivot.add(pArm, pPad);
    root.add(pPivot);
  }

  // --- 5MT Floor Shifter (`GearShifterPivot` at 0.04, 0.58, -0.78) with 4-Fold Accordion Rubber Boot! ---
  const bootBase = new THREE.Group();
  bootBase.position.set(0.04, 0.51, -0.78);
  const bootTrim = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.022, 0.165), dashDarkMat);
  bootBase.add(bootTrim);
  // 4 stacked pleated rubber accordion folds!
  const foldRadii = [0.062, 0.050, 0.039, 0.028];
  for (let i = 0; i < foldRadii.length; i++) {
    const r = foldRadii[i];
    const fold = new THREE.Mesh(new THREE.TorusGeometry(r, 0.012, 8, 16), rubberMat);
    fold.rotation.x = Math.PI / 2;
    fold.position.y = 0.024 + i * 0.024;
    bootBase.add(fold);
  }
  root.add(bootBase);

  const shifterPivot = new THREE.Group();
  shifterPivot.name = 'GearShifterPivot';
  shifterPivot.position.set(0.04, 0.58, -0.78);
  const shiftRod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.010, 0.25, 10), chromeMat);
  shiftRod.position.y = 0.125;
  // Ergonomic tapered black urethane shift knob
  const shiftKnob = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.017, 0.072, 16), dashDarkMat);
  shiftKnob.position.y = 0.265;
  const knobTop = new THREE.Mesh(new THREE.SphereGeometry(0.0255, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), dashDarkMat);
  knobTop.position.y = 0.30;
  // Authentic "1-3-5 / 2-4-R" H-Pattern Cap!
  const patternCap = new THREE.Mesh(
    new THREE.CircleGeometry(0.019, 16),
    new THREE.MeshStandardMaterial({ map: tex.shiftPatternMap, roughness: 0.38 })
  );
  patternCap.rotation.x = -Math.PI / 2;
  patternCap.position.y = 0.326;
  shifterPivot.add(shiftRod, shiftKnob, knobTop, patternCap);
  root.add(shifterPivot);

  // --- Contoured 1990s Vinyl + Plaid Moquette Seats (with Bolsters, Headrest Stays & Seatbelts!) ---
  const seatConfigs = [
    [-0.36, seatPassMat, -1], // Passenger (Haruka) seat with silver duct-tape patch!
    [0.34, seatDriverMat, 1], // Driver seat
  ];
  for (const [sx, sMat, sideSign] of seatConfigs) {
    // Seat cushion base + side bolsters
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.44), sMat);
    cushion.position.set(sx, 0.60, -0.56);
    for (const bx of [-0.21, 0.21]) {
      const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.44, 10), sMat);
      bolster.rotation.x = Math.PI / 2;
      bolster.position.set(sx + bx, 0.62, -0.56);
      root.add(bolster);
    }
    // Contoured backrest + side wings (authentic slight backward recline +0.12!)
    const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.52, 0.105), sMat);
    backrest.position.set(sx, 0.90, -0.34);
    backrest.rotation.x = 0.12;
    for (const bx of [-0.20, 0.20]) {
      const wing = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.48, 10), sMat);
      wing.position.set(sx + bx, 0.90, -0.355);
      wing.rotation.x = 0.12;
      root.add(wing);
    }
    // Twin chrome headrest stays + rounded headrest pad
    for (const hx of [-0.055, 0.055]) {
      const stay = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 8), chromeMat);
      stay.position.set(sx + hx, 1.18, -0.29);
      root.add(stay);
    }
    const headrest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.155, 0.088), sMat);
    headrest.position.set(sx, 1.26, -0.285);
    root.add(cushion, backrest, headrest);

    // B-pillar Seatbelt Strap & Chrome Anchor Loop (positioned cleanly along B-pillar!)
    const beltStrap = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.84, 0.046), rubberMat);
    beltStrap.position.set(sideSign * 0.615, 1.06, -0.23);
    const beltAnchor = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.045, 0.045), chromeMat);
    beltAnchor.position.set(sideSign * 0.615, 1.46, -0.23);
    root.add(beltStrap, beltAnchor);
  }

  // =========================================================================
  // 4. CORRUGATED STEEL CARGO BED (Exact floor y=0.640 for cargoBed3D.js!)
  // =========================================================================
  // Main pressed corrugated steel bed floor
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.08, 1.80), bedSteelMat);
  bedFloor.position.set(0, 0.60, 0.78);
  bedFloor.castShadow = true;
  bedFloor.receiveShadow = true;
  root.add(bedFloor);

  // Left & Right Drop-Side Gates (アオリ: top rolled rail, pressed ribs, hinges, rope hooks!)
  for (const sx of [-1, 1]) {
    const sideGateOuter = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 1.82), paintMat);
    sideGateOuter.position.set(sx * 0.71, 0.80, 0.78);
    sideGateOuter.castShadow = true;
    sideGateOuter.receiveShadow = true;
    root.add(sideGateOuter);

    // Inner corrugated/scratched steel liner on inside of side gates
    const sideGateInner = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.31, 1.76), bedSteelMat);
    sideGateInner.position.set(sx * 0.678, 0.80, 0.78);
    root.add(sideGateInner);

    // Rolled tubular top lip on side gate
    const topLip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.83, 10), paintMat);
    topLip.rotation.x = Math.PI / 2;
    topLip.position.set(sx * 0.71, 0.975, 0.78);
    root.add(topLip);

    // Two crisp horizontal stiffener ribs along exterior
    for (const ry of [0.72, 0.88]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.024, 1.78), paintMat);
      rib.position.set(sx * 0.716, ry, 0.78);
      root.add(rib);
    }

    // 4 Rope Tie-Down Hooks (ロープフック) + 3 Drop-Side Gate Hinges along lower sill!
    for (const hz of [0.05, 0.52, 1.04, 1.52]) {
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0055, 6, 10, Math.PI * 1.4), rustMetalMat);
      hook.rotation.y = Math.PI / 2;
      hook.position.set(sx * 0.735, 0.615, hz);
      root.add(hook);
    }
    for (const bz of [0.18, 0.78, 1.38]) {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.08, 8), rustMetalMat);
      hinge.rotation.x = Math.PI / 2;
      hinge.position.set(sx * 0.735, 0.635, bz);
      root.add(hinge);
    }

    // Black rubber Rear Mudflaps behind rear wheels
    const mudFlap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.27, 0.018), rubberMat);
    mudFlap.position.set(sx * 0.61, 0.29, 1.35);
    root.add(mudFlap);
  }

  // Rear Tailgate with authentic "最大積載量 350kg" & "4WD" decals + side latches & rubber stops!
  const tailGateCore = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.34, 0.055), paintMat);
  tailGateCore.position.set(0, 0.80, 1.675);
  tailGateCore.castShadow = true;
  tailGateCore.receiveShadow = true;
  root.add(tailGateCore);

  const tailGateFace = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.33), tailgateMat);
  tailGateFace.position.set(0, 0.80, 1.706);
  root.add(tailGateFace);

  const tailGateInner = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.31), bedSteelMat);
  tailGateInner.rotation.y = Math.PI;
  tailGateInner.position.set(0, 0.80, 1.644);
  root.add(tailGateInner);

  const tailTopLip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.46, 10), paintMat);
  tailTopLip.rotation.z = Math.PI / 2;
  tailTopLip.position.set(0, 0.975, 1.675);
  root.add(tailTopLip);

  // Rear Tailgate Latches + Rubber Bump Stops
  for (const sx of [-1, 1]) {
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.105, 0.032), chromeMat);
    latch.position.set(sx * 0.728, 0.845, 1.675);
    const bumpStop = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.055, 0.025), rubberMat);
    bumpStop.position.set(sx * 0.60, 0.92, 1.71);
    root.add(latch, bumpStop);
  }

  // Rear Lower Valance Apron + Multi-Lens Prism Tail Lamps (Brake Red / Turn Amber / Reverse White!)
  const rearApron = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.16, 0.08), paintMat);
  rearApron.position.set(0, 0.51, 1.64);
  root.add(rearApron);

  for (const sx of [-1, 1]) {
    const tlBezel = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.105, 0.035), plasticMat);
    tlBezel.position.set(sx * 0.50, 0.51, 1.685);
    root.add(tlBezel);

    // Brake/Tail Red Lens
    const tlRed = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.082, 0.022), tailRedMat);
    tlRed.position.set(sx * 0.45, 0.51, 1.702);
    // Amber Turn Signal Lens (outer)
    const tlAmb = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.082, 0.022), tailAmberMat);
    tlAmb.position.set(sx * 0.59, 0.51, 1.702);
    // Reverse White Lens (inner)
    const tlWht = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.082, 0.022), tailWhiteMat);
    tlWht.position.set(sx * 0.35, 0.51, 1.702);
    root.add(tlRed, tlAmb, tlWht);
  }

  // --- Iconic Japanese Kei Truck Headache Rack (鳥居ガード — with Twin Vertical Bars & Rope Horns!) ---
  for (const sx of [-0.675, 0.675]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.90, 10), paintMat);
    post.position.set(sx, 1.38, -0.095);
    post.castShadow = true;
    // Triangular upper rope-tie horn bracket (ツノ!)
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.095, 4), paintMat);
    horn.position.set(sx * 0.96, 1.875, -0.095);
    horn.rotation.y = Math.PI / 4;
    root.add(post, horn);
  }
  const rackTop = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.40, 10), paintMat);
  rackTop.rotation.z = Math.PI / 2;
  rackTop.position.set(0, 1.82, -0.095);
  rackTop.castShadow = true;
  const rackMid = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 1.36, 10), paintMat);
  rackMid.rotation.z = Math.PI / 2;
  rackMid.position.set(0, 1.18, -0.095);
  root.add(rackTop, rackMid);

  // Twin vertical protection bars framing rear window (authentic Carry/Hijet headache rack!)
  for (const gx of [-0.28, 0.28]) {
    const vBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.64, 8), paintMat);
    vBar.position.set(gx, 1.50, -0.095);
    root.add(vBar);
  }
  // Rubber cushion pads on top bar for carrying ladders/lumber
  for (const px of [-0.46, 0.46]) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.14, 10), rubberMat);
    pad.rotation.z = Math.PI / 2;
    pad.position.set(px, 1.82, -0.095);
    root.add(pad);
  }

  // =========================================================================
  // 5. UPGRADEABLE 3D SNORKEL INTAKE PIPE (`SnorkelAssembly`)
  // =========================================================================
  const snorkel = new THREE.Group();
  snorkel.name = 'SnorkelAssembly';
  snorkel.visible = false;
  const snorkelCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, 0.86, -1.24),
    new THREE.Vector3(-0.76, 1.12, -1.32),
    new THREE.Vector3(-0.73, 1.75, -1.04),
    new THREE.Vector3(-0.72, 1.90, -1.01),
  ]);
  const snorkelPipe = new THREE.Mesh(new THREE.TubeGeometry(snorkelCurve, 20, 0.036, 12, false), plasticMat);
  snorkelPipe.castShadow = true;
  const snorkelHead = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.115, 0.135), plasticMat);
  snorkelHead.position.set(-0.72, 1.92, -1.03);
  const snorkelGrille = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.085, 0.018), chassisDarkMat);
  snorkelGrille.position.set(-0.72, 1.92, -1.10);
  // Stainless steel mounting clamp on A-pillar
  const sClamp = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.085), chromeMat);
  sClamp.position.set(-0.71, 1.48, -1.18);
  snorkel.add(snorkelPipe, snorkelHead, snorkelGrille, sClamp);
  root.add(snorkel);

  // =========================================================================
  // 6. FOUR DETAILED 12-INCH STEEL WHEELS (Front Steering Pivots + Rolling!)
  // =========================================================================
  const wheelCoords = [
    ['WheelFL', 'WheelSteerFL', -0.64, 0.285, -0.95, true],
    ['WheelFR', 'WheelSteerFR', 0.64, 0.285, -0.95, false],
    ['WheelRL', null, -0.64, 0.285, 0.98, true],
    ['WheelRR', null, 0.64, 0.285, 0.98, false],
  ];
  for (const [spinName, steerName, x, y, z, isLeft] of wheelCoords) {
    const { steerPivot, spinPivot } = buildDetailedWheel(isLeft, tex, mats);
    steerPivot.position.set(x, y, z);
    if (steerName) steerPivot.name = steerName;
    spinPivot.name = spinName;
    root.add(steerPivot);
  }

  // Expose live materials on userData for main.js dynamic brake/reverse/headlight glow!
  root.userData.mats = {
    headlightLensMat,
    tailRedMat,
    tailWhiteMat,
  };

  return root;
}
