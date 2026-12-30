import * as THREE from 'three';

/**
 * Weapon balancing & tactile feel specs for K-tora travel's 3 authentic rural-Japan firearms.
 */
export const WEAPON_SPECS = Object.freeze({
  revolver: {
    id: 'revolver',
    name: 'リボルバー (.357)',
    shortName: '1: リボルバー',
    icon: '🔫',
    magSize: 6,
    pellets: 1,
    baseDmg: 42,
    modDmg: 58,
    hsMult: 1.65,
    fireCooldown: 0.34,
    reloadDuration: 1.85,
    boltDuration: 0,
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
  },
  shotgun: {
    id: 'shotgun',
    name: '二連散弾銃 (12G)',
    shortName: '2: 二連散弾銃',
    icon: '💥',
    magSize: 2,
    pellets: 6,
    baseDmg: 19,
    modDmg: 25,
    hsMult: 1.35,
    fireCooldown: 0.42,
    reloadDuration: 1.95,
    boltDuration: 0,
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
  },
  rifle: {
    id: 'rifle',
    name: 'ボルト猟銃 (.308)',
    shortName: '3: ボルト猟銃',
    icon: '🎯',
    magSize: 5,
    pellets: 1,
    baseDmg: 68,
    modDmg: 94,
    hsMult: 1.95,
    fireCooldown: 0.25,
    reloadDuration: 2.15,
    boltDuration: 0.72,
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
  },
});

export const WEAPON_ORDER = ['revolver', 'shotgun', 'rifle'];

function createMaterials() {
  return {
    steel: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.30, metalness: 0.74 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: '#374151', roughness: 0.40, metalness: 0.68 }),
    brightSteel: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.88 }),
    wood: new THREE.MeshStandardMaterial({ color: '#704221', roughness: 0.70, metalness: 0.05 }),
    darkWood: new THREE.MeshStandardMaterial({ color: '#4d2b14', roughness: 0.76, metalness: 0.04 }),
    brass: new THREE.MeshStandardMaterial({ color: '#e5b94c', roughness: 0.25, metalness: 0.92 }),
    spentBrass: new THREE.MeshStandardMaterial({ color: '#5c4b2a', roughness: 0.58, metalness: 0.65 }),
    redShell: new THREE.MeshStandardMaterial({ color: '#c82333', roughness: 0.42, metalness: 0.12 }),
    tritium: new THREE.MeshBasicMaterial({ color: '#4ade80' }),
    orangeSight: new THREE.MeshBasicMaterial({ color: '#fb923c' }),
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

  const muzzleLight = new THREE.PointLight('#ffbe55', 0, 6.0);
  muzzleLight.position.set(x, y, z);
  parent.add(muzzleLight);

  return { muzzlePoint, muzzleFlash, muzzleLight };
}

function buildRevolverModel(m) {
  const root = new THREE.Group();
  const frameLower = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.068, 0.13), m.steel);
  frameLower.position.set(0, 0.008, -0.02);
  const topStrap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.015, 0.125), m.steel);
  topStrap.position.set(0, 0.068, -0.025);
  root.add(frameLower, topStrap);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0165, 0.255, 8), m.steel);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.052, -0.21);
  const barrelRib = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.245), m.darkSteel);
  barrelRib.position.set(0, 0.067, -0.205);
  const underlug = new THREE.Mesh(new THREE.BoxGeometry(0.021, 0.024, 0.225), m.darkSteel);
  underlug.position.set(0, 0.031, -0.195);
  const bore = new THREE.Mesh(new THREE.CircleGeometry(0.0085, 10), m.bore);
  bore.position.set(0, 0.052, -0.339);
  bore.rotation.y = Math.PI;
  root.add(barrel, barrelRib, underlug, bore);

  // Rear sight notch + front tritium sight aligned along (0, 0.086)
  const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.013, 0.016), m.darkSteel);
  rearL.position.set(-0.009, 0.081, 0.032);
  const rearR = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.013, 0.016), m.darkSteel);
  rearR.position.set(0.009, 0.081, 0.032);
  const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.0055, 0.016, 0.018), m.darkSteel);
  frontPost.position.set(0, 0.081, -0.322);
  const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.0042, 0.0042, 0.005), m.tritium);
  frontDot.position.set(0, 0.086, -0.312);
  root.add(rearL, rearR, frontPost, frontDot);

  // Swing-out 6-shot cylinder
  const cylinderPivot = new THREE.Group();
  cylinderPivot.position.set(-0.024, 0.016, -0.028);
  const cylinderMesh = new THREE.Group();
  cylinderMesh.position.set(0.024, 0.022, 0);
  const cylBody = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.068, 12), m.darkSteel);
  cylBody.rotation.x = Math.PI / 2;
  cylinderMesh.add(cylBody);

  const chamberRounds = [];
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const roundMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.072, 8), m.brass.clone());
    roundMesh.rotation.x = Math.PI / 2;
    roundMesh.position.set(Math.sin(ang) * 0.0155, Math.cos(ang) * 0.0155, 0.003);
    cylinderMesh.add(roundMesh);
    chamberRounds.push(roundMesh);
  }
  const ejectorRod = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.095, 8), m.brightSteel);
  ejectorRod.rotation.x = Math.PI / 2;
  ejectorRod.position.set(0, 0, -0.068);
  cylinderMesh.add(ejectorRod);
  cylinderPivot.add(cylinderMesh);
  root.add(cylinderPivot);

  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0, 0.046, 0.044);
  const hammerSpur = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.026, 0.022), m.darkSteel);
  hammerSpur.position.set(0, 0.012, 0.008);
  hammerSpur.rotation.x = -0.35;
  hammerPivot.add(hammerSpur);
  root.add(hammerPivot);

  const guard = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.004, 6, 12, Math.PI * 1.15), m.darkSteel);
  guard.position.set(0, -0.025, -0.005);
  guard.rotation.y = Math.PI / 2;
  guard.rotation.z = Math.PI * 0.9;
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.115, 0.046), m.wood);
  grip.position.set(0, -0.062, 0.062);
  grip.rotation.x = 0.34;
  root.add(guard, grip);

  const muzzle = attachMuzzleRig(root, 0, 0.052, -0.345, 1.0);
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

/**
 * Japanese Rural Hunter's Break-Action Double-Barrel 12-Gauge Shotgun (中折れ二連散弾銃)
 */
function buildShotgunModel(m) {
  const root = new THREE.Group();

  // Rear receiver + walnut stock + break-lever
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.062, 0.14), m.steel);
  receiver.position.set(0, 0.032, 0.02);
  const topLever = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.012, 0.045), m.brightSteel);
  topLever.position.set(0, 0.067, 0.055);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.095, 0.28), m.wood);
  stock.position.set(0, -0.018, 0.20);
  stock.rotation.x = 0.18;
  root.add(receiver, topLever, stock);

  // Break-action hinge pivot at front of receiver (cracks barrels downward on reload!)
  const barrelBreakPivot = new THREE.Group();
  barrelBreakPivot.position.set(0, 0.012, -0.052);

  // Side-by-side twin heavy 12ga barrels + center sight rib + wooden forend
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

  // Twin visible red/brass 12-gauge shells seated in the breech (exposed when cracked open!)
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

  return {
    root,
    ...muzzle,
    barrelBreakPivot,
    topLever,
    shells,
    ejectPoint,
  };
}

/**
 * Precision Bolt-Action Hunting Rifle (.308) with animated rotating/sliding bolt,
 * stripper-clip top loading, and glowing peep iron sights aligned for crisp ADS!
 */
function buildRifleModel(m) {
  const root = new THREE.Group();

  // Long walnut hunting stock + dark steel receiver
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

  // Precision aperture peep sight (rear ring + front hooded tritium post aligned at y=0.092)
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

  // Animated Bolt Assembly (lifts handle UP -> pulls BACK -> ejects brass -> slides FORWARD -> locks DOWN!)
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

  // Stripper clip of 5 brass rounds visible during top-loading reload!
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
  return {
    root,
    ...muzzle,
    boltGroup,
    clipGroup,
    ejectPoint,
  };
}

export function buildAllWeaponViewmodels() {
  const m = createMaterials();
  const group = new THREE.Group();
  const models = {
    revolver: buildRevolverModel(m),
    shotgun: buildShotgunModel(m),
    rifle: buildRifleModel(m),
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
      return models[this.activeId];
    },
  };
  return rig;
}

/**
 * Physical 3D spent shell casing system supporting Revolver brass, Red 12ga Shotgun hulls,
 * and long .308 Rifle brass ejected with authentic arcs, spin, gravity, and ground bounce!
 */
export function createMultiShellCasingSystem(scene) {
  const casings = [];
  const brassGeo = new THREE.CylinderGeometry(0.0065, 0.0072, 0.036, 7);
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
    if (kind === 'rifle') {
      return new THREE.Mesh(rifleGeo, brassMat);
    }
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
          // Twin red 12ga hulls kick backward & up over shoulder!
          vel
            .addScaledVector(right, (i === 0 ? -0.45 : 0.45) + (Math.random() - 0.5) * 0.25)
            .addScaledVector(up, 1.55 + Math.random() * 0.45)
            .addScaledVector(fwd, -1.65 - Math.random() * 0.45);
        } else if (kind === 'rifle') {
          // Single long brass pops crisply out to the right-upward!
          vel
            .addScaledVector(right, 1.65 + Math.random() * 0.55)
            .addScaledVector(up, 1.35 + Math.random() * 0.45)
            .addScaledVector(fwd, -0.35 + (Math.random() - 0.5) * 0.25);
        } else {
          // Revolver cylinder dumps casings left-downward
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
