import * as THREE from 'three';
import { getRotatedCells } from '../game/inventorySystem.js';

/**
 * Live 3D Physical Cargo Bed Renderer (軽トラ荷台3D積載ビジュアライザー)
 *
 * Maps the exact CargoInventory Tetris grid (cols x rows, item x/y/rotation)
 * onto the physical 3D kei truck cargo bed (width 1.32m, length 1.68m, floor y = 0.645m, center z = 0.78m).
 * Visible while driving in Chase view, looking back in VR, walking around on-foot,
 * and from the overhead 3D Cargo Camera when organizing the bed!
 */

const BED_WIDTH = 1.30;
const BED_LENGTH = 1.66;
const BED_FLOOR_Y = 0.645;
const BED_CENTER_Z = 0.78;

function getSharedMaterials() {
  if (getSharedMaterials._cache) return getSharedMaterials._cache;
  getSharedMaterials._cache = {
    fuel: new THREE.MeshPhysicalMaterial({ color: '#dc2626', roughness: 0.36, metalness: 0.25, clearcoat: 0.5 }),
    oil: new THREE.MeshPhysicalMaterial({ color: '#d97706', roughness: 0.32, metalness: 0.22, clearcoat: 0.45 }),
    oilDark: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.45, metalness: 0.35 }),
    capYellow: new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 }),
    ammo: new THREE.MeshStandardMaterial({ color: '#4d5d3b', roughness: 0.72, metalness: 0.32 }),
    brass: new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.35, metalness: 0.78 }),
    repair: new THREE.MeshPhysicalMaterial({ color: '#2563eb', roughness: 0.34, metalness: 0.45, clearcoat: 0.4 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.85 }),
    medWhite: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.42, metalness: 0.08 }),
    medRed: new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.35 }),
    scrap: new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.55, metalness: 0.72 }),
    engine: new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 0.42, metalness: 0.68 }),
    engineMetal: new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.32, metalness: 0.82 }),
    rifleCase: new THREE.MeshStandardMaterial({ color: '#92400e', roughness: 0.55, metalness: 0.38 }),
    gridLine: new THREE.LineBasicMaterial({ color: '#fbbf24', transparent: true, opacity: 0.65 }),
  };
  return getSharedMaterials._cache;
}

function buildItemMesh(kind, boxW, boxL, cellW, cellL, relCells) {
  const m = getSharedMaterials();
  const group = new THREE.Group();
  const pad = 0.025;
  const w = Math.max(0.12, boxW - pad * 2);
  const l = Math.max(0.12, boxL - pad * 2);

  if (kind === 'fuel') {
    // Red steel Jerrycan with handle & yellow spout cap
    const h = 0.34;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m.fuel);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(w * 0.55, 0.055, 0.04), m.fuel);
    handle.position.set(0, h + 0.028, 0);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.05, 10), m.capYellow);
    cap.position.set(w * 0.24, h + 0.025, -l * 0.22);
    group.add(body, handle, cap);
  } else if (kind === 'engine_oil') {
    // Amber 4L Engine Oil Can with dark label band & black cap
    const h = 0.30;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m.oil);
    body.position.y = h * 0.5;
    body.castShadow = true;
    body.receiveShadow = true;
    const label = new THREE.Mesh(new THREE.BoxGeometry(w + 0.008, h * 0.42, l + 0.008), m.oilDark);
    label.position.y = h * 0.48;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.045, 10), m.oilDark);
    cap.position.set(0, h + 0.022, -l * 0.22);
    group.add(body, label, cap);
  } else if (kind === 'ammo') {
    // Olive military ammo crate with brass latches
    const h = 0.22;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m.ammo);
    box.position.y = h * 0.5;
    box.castShadow = true;
    box.receiveShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w + 0.015, 0.035, l + 0.015), m.ammo);
    lid.position.y = h + 0.012;
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, 0.02), m.brass);
    clasp.position.set(0, h * 0.72, l * 0.5 + 0.008);
    group.add(box, lid, clasp);
  } else if (kind === 'repair') {
    // Blue steel mechanics toolbox with chrome top handle
    const h = 0.26;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m.repair);
    box.position.y = h * 0.5;
    box.castShadow = true;
    box.receiveShadow = true;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.035, 0.035), m.chrome);
    handle.position.set(0, h + 0.035, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(w + 0.008, 0.04, l + 0.008), m.chrome);
    stripe.position.y = h * 0.75;
    group.add(box, handle, stripe);
  } else if (kind === 'medkit') {
    // White first-aid box with raised red cross on top
    const h = 0.18;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m.medWhite);
    box.position.y = h * 0.5;
    box.castShadow = true;
    box.receiveShadow = true;
    const crossA = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w, l) * 0.55, 0.015, Math.min(w, l) * 0.18), m.medRed);
    crossA.position.y = h + 0.006;
    const crossB = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w, l) * 0.18, 0.015, Math.min(w, l) * 0.55), m.medRed);
    crossB.position.y = h + 0.006;
    group.add(box, crossA, crossB);
  } else if (kind === 'scrap') {
    // L-shaped riveted steel armor scrap matching exact rotated Tetris cells!
    const h = 0.14;
    const maxC = Math.max(...relCells.map((p) => p[0]));
    const maxR = Math.max(...relCells.map((p) => p[1]));
    for (const [cx, cy] of relCells) {
      const ox = (cx - maxC * 0.5) * cellW;
      const oz = (cy - maxR * 0.5) * cellL;
      const plate = new THREE.Mesh(new THREE.BoxGeometry(cellW - 0.02, h, cellL - 0.02), m.scrap);
      plate.position.set(ox, h * 0.5, oz);
      plate.castShadow = true;
      plate.receiveShadow = true;
      const rivet = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, h + 0.02, 8), m.chrome);
      rivet.position.set(ox, h * 0.5, oz);
      group.add(plate, rivet);
    }
  } else if (kind === 'engine_part') {
    // Metallic engine block / turbo assembly
    const h = 0.24;
    const block = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, h * 0.72, l * 0.9), m.engineMetal);
    block.position.y = h * 0.36;
    block.castShadow = true;
    const cover = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, h * 0.36, l * 0.72), m.engine);
    cover.position.y = h * 0.85;
    const pulley = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.04, 14), m.chrome);
    pulley.rotation.z = Math.PI / 2;
    pulley.position.set(w * 0.44, h * 0.45, 0);
    group.add(block, cover, pulley);
  } else if (kind === 'wpn_revolver' || kind === 'wpn_shotgun' || kind === 'wpn_rifle') {
    // Physical 3D stowed firearm lying flat in the kei truck bed!
    const longAxisX = w >= l;
    const len = Math.max(w, l);
    const thick = Math.min(w, l);
    const gunG = new THREE.Group();
    const stock = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.42, 0.06, Math.min(0.11, thick * 0.55)),
      m.rifleCase
    );
    stock.position.set(-len * 0.25, 0.045, 0);
    const barrelLen = kind === 'wpn_revolver' ? len * 0.52 : len * 0.62;
    const barrel = new THREE.Mesh(
      new THREE.BoxGeometry(barrelLen, 0.045, kind === 'wpn_shotgun' ? 0.075 : 0.042),
      m.scrap
    );
    barrel.position.set(len * 0.16, 0.055, 0);
    const receiver = new THREE.Mesh(
      new THREE.BoxGeometry(len * 0.22, 0.068, Math.min(0.095, thick * 0.48)),
      m.engineMetal
    );
    receiver.position.set(-len * 0.04, 0.058, 0);
    gunG.add(stock, barrel, receiver);
    if (!longAxisX) gunG.rotation.y = Math.PI / 2;
    group.add(gunG);
  } else {
    // rifle_mod: Long reinforced weapon barrel case
    const h = 0.16;
    const cBox = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m.rifleCase);
    cBox.position.y = h * 0.5;
    cBox.castShadow = true;
    cBox.receiveShadow = true;
    const strap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, h + 0.014, Math.min(w, l) * 0.22), m.brass);
    strap.position.y = h * 0.5;
    group.add(cBox, strap);
  }

  return group;
}

/**
 * Rebuilds the 3D cargo meshes & optional puzzle grid lines on the truck bed.
 */
export function syncCargoBed3D(cargoGroup, inventory, showGrid = false) {
  if (!cargoGroup || !inventory) return;
  while (cargoGroup.children.length > 0) {
    cargoGroup.remove(cargoGroup.children[0]);
  }

  const { cols, rows } = inventory.dims;
  const cellW = BED_WIDTH / cols;
  const cellL = BED_LENGTH / rows;
  const startX = -BED_WIDTH * 0.5;
  const startZ = BED_CENTER_Z - BED_LENGTH * 0.5;

  // Draw glowing gold Tetris guide grid on the physical 3D bed floor when organizing!
  if (showGrid) {
    const m = getSharedMaterials();
    const pts = [];
    for (let c = 0; c <= cols; c++) {
      const x = startX + c * cellW;
      pts.push(new THREE.Vector3(x, BED_FLOOR_Y + 0.008, startZ));
      pts.push(new THREE.Vector3(x, BED_FLOOR_Y + 0.008, startZ + BED_LENGTH));
    }
    for (let r = 0; r <= rows; r++) {
      const z = startZ + r * cellL;
      pts.push(new THREE.Vector3(startX, BED_FLOOR_Y + 0.008, z));
      pts.push(new THREE.Vector3(startX + BED_WIDTH, BED_FLOOR_Y + 0.008, z));
    }
    const gridGeo = new THREE.BufferGeometry().setFromPoints(pts);
    cargoGroup.add(new THREE.LineSegments(gridGeo, m.gridLine));
  }

  // Place each stowed item physically onto its exact grid cells on the 3D bed!
  for (const it of inventory.items) {
    if (it.x === null || it.y === null) continue;
    const relCells = getRotatedCells(it.kind, it.rotation);
    const maxC = Math.max(...relCells.map((p) => p[0]));
    const maxR = Math.max(...relCells.map((p) => p[1]));
    const spanCols = maxC + 1;
    const spanRows = maxR + 1;

    const centerX = startX + (it.x + spanCols * 0.5) * cellW;
    const centerZ = startZ + (it.y + spanRows * 0.5) * cellL;
    const mesh = buildItemMesh(it.kind, spanCols * cellW, spanRows * cellL, cellW, cellL, relCells);
    mesh.position.set(centerX, BED_FLOOR_Y, centerZ);
    cargoGroup.add(mesh);
  }
}

/**
 * Builds a physical 3D pickup / two-hand carryable prop mesh matching the exact cargo bed visuals!
 */
export function buildCarryableItemMesh(kind, withGlowRing = false) {
  const relCells = getRotatedCells(kind, 0);
  const maxC = Math.max(...relCells.map((p) => p[0]));
  const maxR = Math.max(...relCells.map((p) => p[1]));
  const cellW = 0.24;
  const cellL = 0.24;
  const mesh = buildItemMesh(kind, (maxC + 1) * cellW, (maxR + 1) * cellL, cellW, cellL, relCells);
  if (withGlowRing) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.36, 18),
      new THREE.MeshBasicMaterial({ color: '#facc15', side: THREE.DoubleSide, transparent: true, opacity: 0.72 })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.02;
    ring.name = 'ItemGlowRing';
    mesh.add(ring);
  }
  return mesh;
}
