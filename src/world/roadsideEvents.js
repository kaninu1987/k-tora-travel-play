import * as THREE from 'three';
import { buildCarryableItemMesh } from './cargoBed3D.js';
import {
  createEnemyEntity,
  pickRoadBeastKind,
  pickRoadblockSquad,
  pickSalvageSquad,
} from './enemyModels.js';
import { pickAmmoLootKind } from './weaponModels.js';

/**
 * Real-time 3D Roadside Events (リアルタイム道中イベント＆車外アクション)
 * Spawns physical 3D roadside landmarks, NPCs, pumps, barricades, live enemies,
 * and traps directly into the 3D road ahead—zero modal freezing!
 */

let eventSeq = 0;

function makeBox(w, h, d, color, roughness = 0.72, metalness = 0.15) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function buildWavingHuman(shirtColor = '#3b82f6', hatColor = '#d97706') {
  const root = new THREE.Group();
  const legs = makeBox(0.38, 0.78, 0.24, '#334155', 0.85, 0.05);
  legs.position.y = 0.39;
  const torso = makeBox(0.46, 0.62, 0.26, shirtColor, 0.78, 0.05);
  torso.position.y = 1.09;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 10),
    new THREE.MeshStandardMaterial({ color: '#e8c4a0', roughness: 0.7 })
  );
  head.position.y = 1.56;
  const hat = makeBox(0.36, 0.1, 0.36, hatColor, 0.8, 0.05);
  hat.position.y = 1.7;

  const armPivot = new THREE.Group();
  armPivot.position.set(0.29, 1.34, 0);
  const arm = makeBox(0.13, 0.56, 0.13, shirtColor, 0.78, 0.05);
  arm.position.y = 0.24;
  armPivot.add(arm);

  const armL = makeBox(0.13, 0.52, 0.13, shirtColor, 0.78, 0.05);
  armL.position.set(-0.29, 1.05, 0);

  root.add(legs, torso, head, hat, armPivot, armL);
  return { root, armPivot };
}

function buildRoadsideBeacon(color = '#f59e0b', height = 3.2) {
  const g = new THREE.Group();
  const pole = makeBox(0.08, height, 0.08, '#475569', 0.6, 0.5);
  pole.position.y = height * 0.5;
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 10),
    new THREE.MeshBasicMaterial({ color })
  );
  lamp.position.y = height + 0.12;
  const light = new THREE.PointLight(color, 2.2, 16);
  light.position.y = height + 0.2;
  g.add(pole, lamp, light);
  return { group: g, lamp, light };
}

function addCrate(stage, _templates, x, y, z, loot, day = 1) {
  if (!stage.worldItems) stage.worldItems = [];
  const list = Array.isArray(loot) ? loot : [loot];
  list.forEach((rawKind, i) => {
    const kind = rawKind === 'ammo' ? pickAmmoLootKind(day) : rawKind;
    const ix = x + (i - (list.length - 1) * 0.5) * 0.85;
    const iz = z + (i % 2) * 0.45;
    const m = buildCarryableItemMesh(kind, true);
    m.position.set(ix, y + 0.05, iz);
    stage.group.add(m);
    stage.worldItems.push({
      id: `rt_wi_${Date.now()}_${++eventSeq}_${i}`,
      kind,
      mesh: m,
      x: ix,
      y: y + 0.05,
      z: iz,
      collected: false,
      carried: false,
    });
  });
}

function addEnemy(stage, _templates, kind, x, y, z, day, hpMult = 1.0) {
  const enemy = createEnemyEntity(kind, {
    id: `rt_en_${Date.now()}_${++eventSeq}`,
    x,
    y,
    z,
    day,
    hpMult,
    attackCooldown: 0.75 + Math.random() * 0.5,
  });
  stage.group.add(enemy.mesh);
  stage.enemies.push(enemy);
  return enemy;
}

/**
 * Spawns a live 3D Roadside Event ~92m ahead of the player so they see it coming
 * and decide in real time whether to slow down, dismount, fight, trade, or drive right past!
 */
export function spawnRealtimeRoadsideEvent(stage, templates, kind, spawnZ, day, hpMult = 1.0) {
  if (!stage) return null;
  eventSeq++;
  const id = `rtev_${day}_${eventSeq}`;
  const corr = stage.getRoadCorridor(spawnZ);
  const cx = corr.mainRoadX ?? corr.centerX;
  const side = eventSeq % 2 === 0 ? 1 : -1;
  const shoulderX = cx + side * 6.4;
  const roadY = stage.getElevation(cx, spawnZ).y;
  const groundY = stage.getGroundY ? stage.getGroundY(shoulderX, spawnZ) : roadY;

  const root = new THREE.Group();
  stage.group.add(root);

  const ev = {
    id,
    kind,
    x: shoulderX,
    z: spawnZ,
    roadX: cx,
    announced: false,
    resolved: false,
    isTrap: false,
    trapTriggered: false,
    interactRadius: 8.5,
    root,
    wavingArm: null,
    beaconLamp: null,
    npcMesh: null,
    label: '',
    promptDriving: '',
    promptOnFoot: '',
    announceLine: '',
    announceMood: 'normal',
  };

  if (kind === 'wandering_merchant') {
    // Parked Mobile Repair & Trade Truck with amber awning & waving merchant!
    const truck = new THREE.Group();
    const cab = makeBox(1.85, 1.55, 1.5, '#b45309', 0.55, 0.25);
    cab.position.set(0, 1.15, 1.25);
    const box = makeBox(2.05, 1.85, 2.95, '#334155', 0.65, 0.3);
    box.position.set(0, 1.35, -0.95);
    const awning = makeBox(1.6, 0.08, 2.8, '#f59e0b', 0.85, 0.05);
    awning.position.set(-side * 1.65, 2.15, -0.95);
    awning.rotation.z = side * 0.16;
    truck.add(cab, box, awning);
    truck.position.set(shoulderX + side * 0.8, groundY, spawnZ);
    root.add(truck);

    const npc = buildWavingHuman('#d97706', '#1e293b');
    npc.root.position.set(shoulderX - side * 1.0, groundY, spawnZ + 0.6);
    npc.root.rotation.y = side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    root.add(npc.root);
    ev.wavingArm = npc.armPivot;
    ev.npcMesh = npc.root;

    const beacon = buildRoadsideBeacon('#fbbf24', 3.4);
    beacon.group.position.set(shoulderX - side * 0.4, groundY, spawnZ - 2.2);
    root.add(beacon.group);
    ev.beaconLamp = beacon.lamp;

    stage.colliders?.push({
      type: 'box',
      minX: shoulderX + side * 0.8 - 1.15,
      maxX: shoulderX + side * 0.8 + 1.15,
      minZ: spawnZ - 2.5,
      maxZ: spawnZ + 2.1,
    });

    ev.label = '🚚 行商人の移動整備トラック';
    ev.interactRadius = 11.0;
    ev.promptDriving = '🚚 行商人トラック：[E] / [A] / クリックで取引・整備';
    ev.promptOnFoot = '🚚 行商人と話す：[E] / [A] / クリックで取引';
    ev.announceLine = 'あ！前方の路肩に行商人の移動整備トラックが停まってるよ！寄って売買していく？';
    ev.announceMood = 'happy';
    return ev;
  }

  if (kind === 'abandoned_gas_station') {
    // Rusted rural roadside gas canopy + interactive manual fuel pump (on-foot work!)
    const canopy = new THREE.Group();
    const roof = makeBox(5.2, 0.28, 4.4, '#991b1b', 0.82, 0.25);
    roof.position.set(0, 3.4, 0);
    const p1 = makeBox(0.28, 3.4, 0.28, '#cbd5e1', 0.6, 0.4);
    p1.position.set(-2.1, 1.7, -1.7);
    const p2 = p1.clone();
    p2.position.set(2.1, 1.7, 1.7);
    const pump = makeBox(0.75, 1.45, 0.55, '#dc2626', 0.45, 0.35);
    pump.position.set(-side * 0.6, 0.72, 0);
    const gauge = makeBox(0.42, 0.35, 0.58, '#fef3c7', 0.3, 0.1);
    gauge.position.set(-side * 0.6, 1.05, 0);
    canopy.add(roof, p1, p2, pump, gauge);
    canopy.position.set(shoulderX + side * 0.9, groundY, spawnZ);
    root.add(canopy);

    const beacon = buildRoadsideBeacon('#38bdf8', 3.6);
    beacon.group.position.set(shoulderX - side * 0.6, groundY, spawnZ + 1.8);
    root.add(beacon.group);
    ev.beaconLamp = beacon.lamp;

    // Spare crate beside pump
    addCrate(stage, templates, shoulderX + side * 0.2, groundY, spawnZ - 2.4, ['ammo', 'scrap']);
    stage.colliders?.push({
      type: 'circle',
      x: shoulderX + side * 0.3,
      z: spawnZ,
      r: 0.95,
    });

    ev.x = shoulderX + side * 0.3;
    ev.interactRadius = 4.6;
    ev.label = '⛽ 廃墟のセルフ給油所';
    ev.promptDriving = '⛽ 廃墟の給油所：停車してサイドB→降車し、手動ポンプから給油しよう！';
    ev.promptOnFoot = '⛽ 手動ポンプで給油する：[E] / [A] / クリック（燃料+38%・騒音注意！）';
    ev.announceLine = '路肩に古いセルフ給油所が見えるよ！停車して降りれば手動ポンプで給油できそう！';
    ev.announceMood = 'happy';
    return ev;
  }

  if (kind === 'stranded_survivor') {
    // 60% Friendly Survivor vs 40% AMBUSH TRAP! (Player cannot tell until close!)
    const isTrap = Math.random() < 0.42;
    ev.isTrap = isTrap;

    // Broken minivan/tent + warm lantern + waving survivor figure
    const van = new THREE.Group();
    const body = makeBox(1.85, 1.38, 3.8, isTrap ? '#4b5563' : '#3b6d8c', 0.72, 0.25);
    body.position.set(0, 0.85, 0);
    body.rotation.y = side * 0.24;
    const hood = makeBox(1.7, 0.08, 1.0, '#64748b', 0.6, 0.35);
    hood.position.set(0, 1.48, 1.45);
    hood.rotation.x = -0.58; // popped hood!
    van.add(body, hood);
    van.position.set(shoulderX + side * 1.1, groundY, spawnZ - 0.6);
    root.add(van);

    const npc = buildWavingHuman('#2563eb', '#f59e0b');
    npc.root.position.set(shoulderX - side * 0.85, groundY, spawnZ + 0.8);
    npc.root.rotation.y = side > 0 ? -Math.PI * 0.45 : Math.PI * 0.45;
    root.add(npc.root);
    ev.wavingArm = npc.armPivot;
    ev.npcMesh = npc.root;

    const beacon = buildRoadsideBeacon('#fb923c', 2.4);
    beacon.group.position.set(shoulderX - side * 0.4, groundY, spawnZ + 2.2);
    root.add(beacon.group);
    ev.beaconLamp = beacon.lamp;

    stage.colliders?.push({
      type: 'box',
      minX: shoulderX + side * 1.1 - 1.2,
      maxX: shoulderX + side * 1.1 + 1.2,
      minZ: spawnZ - 2.6,
      maxZ: spawnZ + 1.6,
    });

    ev.x = shoulderX - side * 0.85;
    ev.z = spawnZ + 0.8;
    ev.interactRadius = 5.4;
    ev.label = '🤝 路肩の生存者？';
    ev.promptDriving = '🤝 路肩で誰かが手を振っている：停車して降りて様子を見る（罠に注意…）';
    ev.promptOnFoot = '🤝 生存者に話しかける：[E] / [A] / クリック';
    ev.announceLine = 'あれ、路肩で誰かが手を振ってるよ！困ってる生存者かな……でも罠かもしれないから気をつけて近づこう！';
    ev.announceMood = 'surprised';
    return ev;
  }

  if (kind === 'raider_roadblock') {
    // Live 3D Raider Barricade right across the road (drive around/ram OR stop & snipe!)
    const coneTpl = templates.propTemplates.TrafficCone;
    for (let i = -1; i <= 1; i++) {
      const bx = cx + i * 2.1;
      const by = stage.getElevation(bx, spawnZ).y;
      const barrel = makeBox(1.25, 0.95, 0.72, i === 0 ? '#b91c1c' : '#57534e', 0.78, 0.35);
      barrel.position.set(bx, by + 0.48, spawnZ);
      root.add(barrel);
      if (coneTpl) {
        const c = coneTpl.clone(true);
        c.position.set(bx + 0.7, by, spawnZ + 1.2);
        root.add(c);
      }
      stage.obstacles.push({ x: bx, z: spawnZ, radius: 0.78, isCone: false, isBarricade: true, hit: false });
    }
    const beacon = buildRoadsideBeacon('#ef4444', 3.0);
    beacon.group.position.set(cx + side * 4.2, roadY, spawnZ);
    root.add(beacon.group);
    ev.beaconLamp = beacon.lamp;

    // Live enemies guarding the barricade (scales progressively from Day 1 to Day 5+!) + crates
    const squad = pickRoadblockSquad(day);
    squad.forEach((ek, idx) => {
      const ox = (idx - (squad.length - 1) * 0.5) * 2.5;
      addEnemy(stage, templates, ek, cx + ox, roadY, spawnZ - 3.0 - idx * 1.1, day, hpMult);
    });
    addCrate(stage, templates, cx - 2.0, roadY, spawnZ - 8.5, ['engine_part', 'scrap'], day);
    addCrate(stage, templates, cx + 2.2, roadY, spawnZ - 8.5, ['fuel', 'ammo'], day);

    ev.x = cx;
    ev.interactRadius = 0; // Pure real-time combat / bypass!
    ev.label = '⚠ 略奪者のバリケード';
    ev.announceLine = '前方、略奪者のバリケードだ！手前で降りて銃で制圧するか、路肩を強行突破するか選んで！';
    ev.announceMood = 'worried';
    return ev;
  }

  if (kind === 'boar_herd') {
    // Live Mutant Beast Pack on the road (Boars Day 1, + Feral Hounds Day 2+, + Stalker Day 5+)
    for (let i = 0; i < 3; i++) {
      const bx = cx + (i - 1) * 2.8;
      const bz = spawnZ - i * 2.2;
      const by = stage.getElevation(bx, bz).y;
      addEnemy(stage, templates, pickRoadBeastKind(day, i), bx, by, bz, day, hpMult);
    }
    addCrate(stage, templates, cx + side * 3.4, roadY, spawnZ - 3.5, ['fuel', 'medkit'], day);

    ev.x = cx;
    ev.interactRadius = 0;
    ev.label = day >= 2 ? '🐾 変異獣の群れ' : '🐗 変異イノシシの群れ';
    ev.announceLine = 'うわっ、前方に変異獣の群れが道路を塞いでる！銃で狩って物資を取るか、避けて駆け抜けよう！';
    ev.announceMood = 'surprised';
    return ev;
  }

  // Default: mutant_scavengers (overturned salvage wreck on shoulder + live progressive guards + crates)
  const wreck = makeBox(2.2, 1.45, 4.4, '#64748b', 0.85, 0.35);
  wreck.position.set(shoulderX + side * 0.7, groundY + 0.75, spawnZ);
  wreck.rotation.z = side * 0.65;
  wreck.rotation.y = side * 0.25;
  root.add(wreck);

  const beacon = buildRoadsideBeacon('#facc15', 2.8);
  beacon.group.position.set(shoulderX - side * 0.5, groundY, spawnZ + 2.0);
  root.add(beacon.group);
  ev.beaconLamp = beacon.lamp;

  const salvSquad = pickSalvageSquad(day);
  salvSquad.forEach((ek, idx) => {
    addEnemy(
      stage,
      templates,
      ek,
      shoulderX - side * (1.4 - idx * 1.4),
      groundY,
      spawnZ - 1.5 - idx * 2.2,
      day,
      hpMult
    );
  });
  addCrate(stage, templates, shoulderX - side * 0.6, groundY, spawnZ - 3.0, ['fuel', 'repair'], day);
  addCrate(stage, templates, shoulderX + side * 1.5, groundY, spawnZ - 5.5, ['scrap', 'ammo'], day);

  ev.x = shoulderX;
  ev.interactRadius = 0;
  ev.label = '🐾 横転廃車サルベージ';
  ev.announceLine = '路肩に横転した輸送車と物資クレートがあるよ！敵が群がってるけど、降りて片付ければお宝ゲットだね！';
  ev.announceMood = 'focused';
  return ev;
}

/**
 * Triggers a Survivor Camp Ambush Trap in real time:
 * hides the fake waving NPC and spawns 3 hostile ambush enemies + high-value trap stash crate!
 */
export function triggerSurvivorAmbush(stage, templates, ev, day, hpMult = 1.0) {
  if (!stage || !ev || ev.trapTriggered) return [];
  ev.trapTriggered = true;
  ev.resolved = true;
  if (ev.npcMesh) ev.npcMesh.visible = false;

  const baseY = stage.getGroundY ? stage.getGroundY(ev.x, ev.z) : stage.getElevation(ev.x, ev.z).y;
  const spawned = [];
  const ambushKinds =
    day >= 5
      ? ['heavy_raider', 'stalker', 'raider']
      : day >= 4
        ? ['heavy_raider', 'raider', 'hound']
        : day >= 2
          ? ['raider', 'hound', 'raider']
          : ['raider', 'raider', 'raider'];
  const offsets = [
    [0, 0],
    [-2.4, -3.2],
    [2.5, -2.6],
  ];
  offsets.forEach(([ox, oz], idx) => {
    const ex = ev.x + ox;
    const ez = ev.z + oz;
    const ey = stage.getGroundY ? stage.getGroundY(ex, ez) : baseY;
    const e = addEnemy(stage, templates, ambushKinds[idx], ex, ey, ez, day, hpMult);
    if (e) spawned.push(e);
  });
  addCrate(stage, templates, ev.x, baseY, ev.z - 4.2, ['engine_part', 'scrap', 'ammo'], day);
  return spawned;
}
