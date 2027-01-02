import * as THREE from 'three';
import { buildCarryableItemMesh } from './cargoBed3D.js';
import { createEnemyEntity, pickBuildingGuardKind } from './enemyModels.js';
import { pickAmmoLootKind, rollBuildingWeaponLoot } from './weaponModels.js';

/**
 * Procedural Multi-Room Enterable Ruined Building Generator (v6.0)
 *
 * Builds genuinely enterable buildings with exterior walls, interior partition walls,
 * walkable doorway openings (exact per-segment AABB colliders!), weathered roof slabs,
 * interior shelves/counters, lurking enemies, and physical carryable 3D loot items!
 *
 * Sizes scale with progression:
 *  - 'small'  (Day 1-2): 2 rooms  (11m × 9m) — Roadside Konbini / Auto Garage
 *  - 'medium' (Day 3-4): 4 rooms  (14m × 13m) — Abandoned Clinic / Gas Office / Motel
 *  - 'large'  (Day 5+) : 6 rooms  (18m × 15m) — Ruined Supermarket / Logistics Depot
 */

let sharedBuildingMats = null;

function getBuildingMats() {
  if (sharedBuildingMats) return sharedBuildingMats;
  sharedBuildingMats = {
    extWall: new THREE.MeshStandardMaterial({ color: '#8a8275', roughness: 0.92, metalness: 0.04 }),
    extWallCity: new THREE.MeshStandardMaterial({ color: '#6b7280', roughness: 0.90, metalness: 0.08 }),
    extWallDesert: new THREE.MeshStandardMaterial({ color: '#b89b72', roughness: 0.94, metalness: 0.02 }),
    intWall: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.88, metalness: 0.02 }),
    floor: new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.86, metalness: 0.05 }),
    roof: new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.92, metalness: 0.15 }),
    trim: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.65, metalness: 0.2 }),
    shelf: new THREE.MeshStandardMaterial({ color: '#6b4c35', roughness: 0.85, metalness: 0.1 }),
    lampGlow: new THREE.MeshStandardMaterial({
      color: '#fde68a',
      emissive: '#f59e0b',
      emissiveIntensity: 1.4,
      roughness: 0.4,
    }),
  };
  return sharedBuildingMats;
}

/**
 * Adds a wall segment in local building space AND registers its world-space AABB collider
 * (supports 0 / 90 / 180 / 270 deg building Y-rotation so doorways stay 100% crisp!).
 */
function addWallSegment(group, colliders, mat, cx, cz, lenX, lenZ, height, originX, originY, originZ, rotQuarters = 0) {
  const geo = new THREE.BoxGeometry(lenX, height, lenZ);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(cx, height * 0.5, cz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  // Transform center & extents by rotQuarters * 90 deg around Y
  const q = ((rotQuarters % 4) + 4) % 4;
  let wx = cx;
  let wz = cz;
  let ex = lenX * 0.5;
  let ez = lenZ * 0.5;
  if (q === 1) {
    wx = cz;
    wz = -cx;
    [ex, ez] = [ez, ex];
  } else if (q === 2) {
    wx = -cx;
    wz = -cz;
  } else if (q === 3) {
    wx = -cz;
    wz = cx;
    [ex, ez] = [ez, ex];
  }
  colliders.push({
    type: 'box',
    minX: originX + wx - ex,
    maxX: originX + wx + ex,
    minZ: originZ + wz - ez,
    maxZ: originZ + wz + ez,
  });
}

function localToWorld(lx, lz, originX, originZ, rotQuarters = 0) {
  const q = ((rotQuarters % 4) + 4) % 4;
  if (q === 1) return { x: originX + lz, z: originZ - lx };
  if (q === 2) return { x: originX - lx, z: originZ - lz };
  if (q === 3) return { x: originX - lz, z: originZ + lx };
  return { x: originX + lx, z: originZ + lz };
}

/**
 * Adds a wall with a centered walkable doorway opening (width = doorW) along X or Z.
 */
function addWallWithDoor(
  group, colliders, mat, axis, fixedPos, spanMin, spanMax, doorCenter, doorW, wallThick, height,
  originX, originY, originZ, rotQuarters
) {
  const dMin = Math.max(spanMin, doorCenter - doorW * 0.5);
  const dMax = Math.min(spanMax, doorCenter + doorW * 0.5);

  if (axis === 'X') {
    if (dMin - spanMin > 0.2) {
      const len = dMin - spanMin;
      addWallSegment(group, colliders, mat, spanMin + len * 0.5, fixedPos, len, wallThick, height, originX, originY, originZ, rotQuarters);
    }
    if (spanMax - dMax > 0.2) {
      const len = spanMax - dMax;
      addWallSegment(group, colliders, mat, dMax + len * 0.5, fixedPos, len, wallThick, height, originX, originY, originZ, rotQuarters);
    }
    // Overhead doorway lintel (visual only, walkable underneath!)
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(dMax - dMin, 0.72, wallThick), mat);
    lintel.position.set((dMin + dMax) * 0.5, height - 0.36, fixedPos);
    group.add(lintel);
  } else {
    if (dMin - spanMin > 0.2) {
      const len = dMin - spanMin;
      addWallSegment(group, colliders, mat, fixedPos, spanMin + len * 0.5, wallThick, len, height, originX, originY, originZ, rotQuarters);
    }
    if (spanMax - dMax > 0.2) {
      const len = spanMax - dMax;
      addWallSegment(group, colliders, mat, fixedPos, dMax + len * 0.5, wallThick, len, height, originX, originY, originZ, rotQuarters);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(wallThick, 0.72, dMax - dMin), mat);
    lintel.position.set(fixedPos, height - 0.36, (dMin + dMax) * 0.5);
    group.add(lintel);
  }
}

/**
 * Spawns an enterable multi-room building into `stage.group` at `(originX, originY, originZ)`.
 * Facing direction is controlled by `rotQuarters` (0 = front entrance at +Z, 1 = +X, 2 = -Z, 3 = -X).
 */
export function buildMultiRoomBuilding(stage, templates, opts) {
  const {
    id = 'bldg',
    label = '廃墟の建物',
    x: originX,
    y: originY,
    z: originZ,
    rotQuarters = 0, // 0: door faces +Z; 3: door faces -X (facing road on left); 1: door faces +X
    size = 'small',  // 'small' (2 rooms) | 'medium' (4 rooms) | 'large' (6 rooms)
    biome = 'mountain_pass',
    day = 1,
    enemyHpMult = 1.0,
    lootKinds = null,
    spawnEnemies = true,
  } = opts;

  const mats = getBuildingMats();
  const extMat =
    biome === 'desert' ? mats.extWallDesert : biome === 'ruined_city' ? mats.extWallCity : mats.extWall;

  const dims =
    size === 'large'
      ? { W: 16.0, D: 14.0, H: 3.6, rooms: 6 }
      : size === 'medium'
        ? { W: 13.0, D: 12.0, H: 3.4, rooms: 4 }
        : { W: 10.4, D: 9.0, H: 3.2, rooms: 2 };

  const halfW = dims.W * 0.5;
  const halfD = dims.D * 0.5;
  const wallT = 0.34;
  const doorW = 2.2;

  const bGroup = new THREE.Group();
  bGroup.position.set(originX, originY, originZ);
  bGroup.rotation.y = ((rotQuarters % 4) * Math.PI) / 2;

  // Floor slab (slightly raised above ground so grass never pokes through)
  const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(dims.W, 0.16, dims.D), mats.floor);
  floorMesh.position.y = 0.08;
  floorMesh.receiveShadow = true;
  bGroup.add(floorMesh);

  // Roof slab with weathered skylight cutout look & signboard trim on front (+Z)
  const roofMesh = new THREE.Mesh(new THREE.BoxGeometry(dims.W + 0.5, 0.24, dims.D + 0.5), mats.roof);
  roofMesh.position.y = dims.H + 0.12;
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  bGroup.add(roofMesh);

  const trimBar = new THREE.Mesh(new THREE.BoxGeometry(dims.W + 0.4, 0.38, 0.26), mats.trim);
  trimBar.position.set(0, dims.H - 0.1, halfD + 0.18);
  bGroup.add(trimBar);

  // Warm dim porch lantern above entrance so players spot the doorway even in fog/PS1 filter!
  const porchLamp = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.18, 0.22), mats.lampGlow);
  porchLamp.position.set(0, dims.H - 0.55, halfD + 0.24);
  bGroup.add(porchLamp);

  // Exterior 4 walls (Front wall at +halfD has main entrance doorway at x=0)
  addWallWithDoor(
    bGroup, stage.colliders, extMat, 'X', halfD, -halfW, halfW, 0, doorW + 0.35, wallT, dims.H,
    originX, originY, originZ, rotQuarters
  );
  // Back wall (-halfD), Left wall (-halfW), Right wall (+halfW)
  addWallSegment(bGroup, stage.colliders, extMat, 0, -halfD, dims.W, wallT, dims.H, originX, originY, originZ, rotQuarters);
  addWallSegment(bGroup, stage.colliders, extMat, -halfW, 0, wallT, dims.D, dims.H, originX, originY, originZ, rotQuarters);
  addWallSegment(bGroup, stage.colliders, extMat, halfW, 0, wallT, dims.D, dims.H, originX, originY, originZ, rotQuarters);

  // Interior partition walls + room centers for loot & enemies!
  const roomSpots = [];
  if (size === 'small') {
    // 2 Rooms: Front Shop (+Z) & Back Storage (-Z), divided at z = -0.4 with doorway at x = -1.8
    addWallWithDoor(
      bGroup, stage.colliders, mats.intWall, 'X', -0.4, -halfW + 0.2, halfW - 0.2, -1.8, doorW, 0.24, dims.H,
      originX, originY, originZ, rotQuarters
    );
    roomSpots.push(
      { lx: 2.6, lz: 2.0, inner: false },
      { lx: -2.4, lz: -2.5, inner: true },
      { lx: 2.8, lz: -2.6, inner: true }
    );
  } else if (size === 'medium') {
    // 4 Rooms: Cross-partition (front/back at z=0.4, left/right at x=0) with 3 interior doorways!
    addWallWithDoor(
      bGroup, stage.colliders, mats.intWall, 'X', 0.4, -halfW + 0.2, 0, -3.2, doorW, 0.24, dims.H,
      originX, originY, originZ, rotQuarters
    );
    addWallWithDoor(
      bGroup, stage.colliders, mats.intWall, 'X', 0.4, 0, halfW - 0.2, 3.2, doorW, 0.24, dims.H,
      originX, originY, originZ, rotQuarters
    );
    addWallWithDoor(
      bGroup, stage.colliders, mats.intWall, 'Z', 0, -halfD + 0.2, 0.4, -2.8, doorW, 0.24, dims.H,
      originX, originY, originZ, rotQuarters
    );
    roomSpots.push(
      { lx: -3.6, lz: 3.1, inner: false },
      { lx: 3.6, lz: 3.1, inner: false },
      { lx: -3.8, lz: -3.2, inner: true },
      { lx: 3.8, lz: -3.2, inner: true }
    );
  } else {
    // 6 Rooms: Central hallway (x in [-2.2, 2.2]) with 3 left rooms & 3 right rooms!
    // Left hallway wall (x = -2.2) with 2 doorways
    addWallWithDoor(
      bGroup, stage.colliders, mats.intWall, 'Z', -2.2, 0.0, halfD - 0.2, 3.4, doorW, 0.24, dims.H,
      originX, originY, originZ, rotQuarters
    );
    addWallWithDoor(
      bGroup, stage.colliders, mats.intWall, 'Z', -2.2, -halfD + 0.2, 0.0, -3.6, doorW, 0.24, dims.H,
      originX, originY, originZ, rotQuarters
    );
    // Right hallway wall (x = +2.2) with 2 doorways
    addWallWithDoor(
      bGroup, stage.colliders, mats.intWall, 'Z', 2.2, 0.0, halfD - 0.2, 3.4, doorW, 0.24, dims.H,
      originX, originY, originZ, rotQuarters
    );
    addWallWithDoor(
      bGroup, stage.colliders, mats.intWall, 'Z', 2.2, -halfD + 0.2, 0.0, -3.6, doorW, 0.24, dims.H,
      originX, originY, originZ, rotQuarters
    );
    // Cross dividers separating front & back side-rooms
    addWallSegment(bGroup, stage.colliders, mats.intWall, -5.1, 0.0, 5.6, 0.24, dims.H, originX, originY, originZ, rotQuarters);
    addWallSegment(bGroup, stage.colliders, mats.intWall, 5.1, 0.0, 5.6, 0.24, dims.H, originX, originY, originZ, rotQuarters);

    roomSpots.push(
      { lx: -5.2, lz: 3.8, inner: false },
      { lx: 5.2, lz: 3.8, inner: false },
      { lx: -5.2, lz: -3.8, inner: true },
      { lx: 5.2, lz: -3.8, inner: true },
      { lx: 0.0, lz: -4.8, inner: true }
    );
  }

  // Interior ceiling lights + wooden supply tables under each loot spot
  const defaultLoot =
    size === 'large'
      ? ['engine_oil', 'fuel', 'engine_part', pickAmmoLootKind(day), day >= 3 ? 'rifle_mod' : 'scrap']
      : size === 'medium'
        ? ['engine_oil', 'fuel', 'engine_part', pickAmmoLootKind(day)]
        : ['engine_oil', 'fuel', pickAmmoLootKind(day)];
  const itemsToPlace = [...(lootKinds || defaultLoot)].map((k) => (k === 'ammo' ? pickAmmoLootKind(day) : k));

  // Scarce rarity-gated firearm drop in the deepest back room of the building!
  const rolledWpn = rollBuildingWeaponLoot(day, size);
  if (rolledWpn && itemsToPlace.length > 0) {
    itemsToPlace[itemsToPlace.length - 1] = rolledWpn;
  }

  if (!stage.worldItems) stage.worldItems = [];

  for (let i = 0; i < Math.min(itemsToPlace.length, roomSpots.length); i++) {
    const spot = roomSpots[i];
    const kind = itemsToPlace[i];
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.52, 0.72), mats.shelf);
    tbl.position.set(spot.lx, 0.26 + 0.16, spot.lz);
    tbl.castShadow = true;
    tbl.receiveShadow = true;
    bGroup.add(tbl);

    if (spot.inner) {
      const cLamp = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.08, 0.45), mats.lampGlow);
      cLamp.position.set(spot.lx, dims.H - 0.08, spot.lz);
      bGroup.add(cLamp);
    }

    const wp = localToWorld(spot.lx, spot.lz, originX, originZ, rotQuarters);
    const itemMesh = buildCarryableItemMesh(kind, true);
    itemMesh.position.set(wp.x, originY + 0.68, wp.z);
    stage.group.add(itemMesh);

    stage.worldItems.push({
      id: `witem_${id}_${i}`,
      kind,
      mesh: itemMesh,
      x: wp.x,
      y: originY + 0.68,
      z: wp.z,
      collected: false,
      carried: false,
      roomBuildingId: id,
    });
  }

  // Spawn 1–2 progressive articulated interior guard enemies in inner rooms!
  if (spawnEnemies) {
    const innerSpots = roomSpots.filter((r) => r.inner);
    const guardCount = size === 'large' ? 2 : size === 'medium' && day >= 4 ? 2 : 1;
    for (let g = 0; g < Math.min(guardCount, innerSpots.length); g++) {
      const spot = innerSpots[g];
      const ek = pickBuildingGuardKind(day, size, g);
      const wp = localToWorld(spot.lx * 0.68, spot.lz + 0.9, originX, originZ, rotQuarters);
      const enemy = createEnemyEntity(ek, {
        id: `en_${id}_${g}`,
        x: wp.x,
        y: originY + 0.16,
        z: wp.z,
        day,
        hpMult: enemyHpMult,
        attackCooldown: 1.15 + g * 0.35,
        isInterior: true,
        isRoamingRoadBeast: false,
      });
      stage.group.add(enemy.mesh);
      stage.enemies.push(enemy);
    }
  }

  stage.group.add(bGroup);

  const entranceWorld = localToWorld(0, halfD + 2.8, originX, originZ, rotQuarters);
  return {
    id,
    label,
    x: originX,
    z: originZ,
    entranceX: entranceWorld.x,
    entranceZ: entranceWorld.z,
    rooms: dims.rooms,
    size,
    radius: Math.max(halfW, halfD) + 2.5,
  };
}
