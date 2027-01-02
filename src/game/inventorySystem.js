export const ITEM_CATALOG = {
  fuel: {
    kind: 'fuel',
    name: 'ガソリン携行缶',
    shortName: '燃料缶',
    desc: '軽トラの燃料を +38% 補給する',
    color: '#d94b38',
    icon: '⛽',
    cells: [[0, 0], [1, 0], [0, 1], [1, 1]],
    usable: true,
  },
  engine_oil: {
    kind: 'engine_oil',
    name: 'エンジンオイル缶',
    shortName: 'オイル缶',
    desc: 'エンジンオイルを +55% 補充（枯渇すると焼き付き・出力低下！）',
    color: '#b45309',
    icon: '🛢',
    cells: [[0, 0], [0, 1]],
    usable: true,
  },
  ammo: {
    kind: 'ammo',
    name: '弾薬ボックス',
    shortName: '弾薬',
    desc: '予備弾薬を +18 発補充する',
    color: '#c9982c',
    icon: '🔫',
    cells: [[0, 0], [1, 0]],
    usable: true,
  },
  repair: {
    kind: 'repair',
    name: '修理工具セット',
    shortName: '修理',
    desc: '軽トラの車体耐久を +40 回復する',
    color: '#3b82b8',
    icon: '🔧',
    cells: [[0, 0], [1, 0], [0, 1], [1, 1]],
    usable: true,
  },
  medkit: {
    kind: 'medkit',
    name: '救急キット',
    shortName: '救急',
    desc: 'ドライバーの体力を +45 回復する',
    color: '#2fa86b',
    icon: '➕',
    cells: [[0, 0], [0, 1]],
    usable: true,
  },
  scrap: {
    kind: 'scrap',
    name: '装甲スクラップ',
    shortName: '装甲材',
    desc: 'トラック改造（装甲板・荷台ラック）に使用',
    color: '#6b7582',
    icon: '🛡️',
    cells: [[0, 0], [0, 1], [1, 1]],
    usable: false,
  },
  engine_part: {
    kind: 'engine_part',
    name: 'エンジン部品',
    shortName: '機械部品',
    desc: 'トラック改造（エンジン・荷台ラック）に使用',
    color: '#8b5fbf',
    icon: '⚙️',
    cells: [[0, 0], [1, 0]],
    usable: false,
  },
  rifle_mod: {
    kind: 'rifle_mod',
    name: '強化バレル',
    shortName: '強化銃身',
    desc: '荷台に積んでおくと銃の威力が +40% 上昇',
    color: '#d97724',
    icon: '🎯',
    cells: [[0, 0], [1, 0], [2, 0]],
    usable: false,
  },
  wpn_revolver: {
    kind: 'wpn_revolver',
    name: 'サバイバル・リボルバー (.357)',
    shortName: 'リボルバー',
    desc: '6発装填・片手持ち対応の万能サイドアーム（荷台から装備切替可）',
    color: '#475569',
    icon: '🔫',
    cells: [[0, 0], [1, 0]],
    usable: false,
    isWeapon: true,
    weaponId: 'revolver',
  },
  wpn_shotgun: {
    kind: 'wpn_shotgun',
    name: '二連散弾銃 (12G 中折れ式)',
    shortName: '二連散弾銃',
    desc: '2発装填・6ペレット近距離最強の散弾銃（両手持ち対応・荷台から装備切替可）',
    color: '#7c2d12',
    icon: '💥',
    cells: [[0, 0], [1, 0], [2, 0]],
    usable: false,
    isWeapon: true,
    weaponId: 'shotgun',
  },
  wpn_rifle: {
    kind: 'wpn_rifle',
    name: 'ボルトアクション猟銃 (.308)',
    shortName: 'ボルト猟銃',
    desc: '5発装填・高威力遠距離狙撃ライフル（両手持ち対応・荷台から装備切替可）',
    color: '#3f6212',
    icon: '🎯',
    cells: [[0, 0], [1, 0], [2, 0], [3, 0]],
    usable: false,
    isWeapon: true,
    weaponId: 'rifle',
  },
};

export function getGridDimensions(upgrades) {
  if (upgrades.rack >= 2) return { cols: 6, rows: 5 };
  if (upgrades.rack === 1) return { cols: 5, rows: 5 };
  return { cols: 4, rows: 4 };
}

export function getRotatedCells(kind, rotation) {
  const base = ITEM_CATALOG[kind].cells;
  let pts = base.map(([x, y]) => [x, y]);
  for (let r = 0; r < rotation; r++) {
    pts = pts.map(([x, y]) => [-y, x]);
  }
  const minX = Math.min(...pts.map((p) => p[0]));
  const minY = Math.min(...pts.map((p) => p[1]));
  return pts.map(([x, y]) => [x - minX, y - minY]);
}

let nextItemId = 1;
export function createGridItem(kind) {
  return {
    id: `item_${Date.now().toString(36)}_${nextItemId++}`,
    kind,
    rotation: 0,
    x: null,
    y: null,
  };
}

export class CargoInventory {
  constructor() {
    this.items = [];
    this.upgrades = { armor: 0, engine: 0, rack: 0, snorkel: 0 };
    this.resetStarterLoadout();
  }

  resetStarterLoadout() {
    this.upgrades = { armor: 0, engine: 0, rack: 0, snorkel: 0 };
    this.items = [];
    // Starter: Revolver equipped on chest holster; Rifle (4x1) & Shotgun (3x1) + supplies fit cleanly in 4x4 bed!
    this.addItemAutoFit('wpn_rifle');
    this.addItemAutoFit('wpn_shotgun');
    this.addItemAutoFit('medkit');
    this.addItemAutoFit('fuel');
    this.addItemAutoFit('ammo');
  }

  get dims() {
    return getGridDimensions(this.upgrades);
  }

  canPlace(kind, rotation, gx, gy, ignoreItemId) {
    const { cols, rows } = this.dims;
    const cells = getRotatedCells(kind, rotation);
    const occupied = new Set();
    for (const it of this.items) {
      if (it.id === ignoreItemId || it.x === null || it.y === null) continue;
      for (const [dx, dy] of getRotatedCells(it.kind, it.rotation)) {
        occupied.add(`${it.x + dx},${it.y + dy}`);
      }
    }
    for (const [dx, dy] of cells) {
      const tx = gx + dx;
      const ty = gy + dy;
      if (tx < 0 || ty < 0 || tx >= cols || ty >= rows) return false;
      if (occupied.has(`${tx},${ty}`)) return false;
    }
    return true;
  }

  addItemAutoFit(kind) {
    const item = createGridItem(kind);
    const { cols, rows } = this.dims;
    for (let rot = 0; rot < 4; rot++) {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (this.canPlace(kind, rot, x, y)) {
            item.rotation = rot;
            item.x = x;
            item.y = y;
            this.items.push(item);
            return item;
          }
        }
      }
    }
    this.items.push(item);
    return item;
  }

  moveItem(itemId, gx, gy, rotation) {
    const item = this.items.find((i) => i.id === itemId);
    if (!item) return false;
    const r = rotation ?? item.rotation;
    if (!this.canPlace(item.kind, r, gx, gy, item.id)) return false;
    item.x = gx;
    item.y = gy;
    item.rotation = r;
    return true;
  }

  removeItem(itemId) {
    const idx = this.items.findIndex((i) => i.id === itemId);
    if (idx === -1) return null;
    const [removed] = this.items.splice(idx, 1);
    return removed;
  }

  countStowed(kind) {
    return this.items.filter((i) => i.kind === kind && i.x !== null && i.y !== null).length;
  }

  countAll(kind) {
    return this.items.filter((i) => i.kind === kind).length;
  }

  consumeKind(kind, count) {
    const matching = this.items.filter((i) => i.kind === kind);
    if (matching.length < count) return false;
    for (let i = 0; i < count; i++) this.removeItem(matching[i].id);
    return true;
  }

  hasRifleMod() {
    return this.countStowed('rifle_mod') > 0;
  }

  canUpgrade(type) {
    if (type === 'armor') {
      if (this.upgrades.armor >= 3) return { ok: false, costText: 'MAX', maxed: true };
      const need = this.upgrades.armor + 1;
      return { ok: this.countAll('scrap') >= need, costText: `装甲材 ×${need}`, maxed: false };
    }
    if (type === 'engine') {
      if (this.upgrades.engine >= 3) return { ok: false, costText: 'MAX', maxed: true };
      const need = this.upgrades.engine + 1;
      return { ok: this.countAll('engine_part') >= need, costText: `機械部品 ×${need}`, maxed: false };
    }
    if (type === 'snorkel') {
      if (this.upgrades.snorkel >= 1) return { ok: false, costText: '装備済', maxed: true };
      return {
        ok: this.countAll('scrap') >= 1 && this.countAll('engine_part') >= 1,
        costText: '装甲材 ×1 + 機械部品 ×1',
        maxed: false,
      };
    }
    if (this.upgrades.rack >= 2) return { ok: false, costText: 'MAX', maxed: true };
    return {
      ok: this.countAll('scrap') >= 1 && this.countAll('engine_part') >= 1,
      costText: '装甲材 ×1 + 機械部品 ×1',
      maxed: false,
    };
  }

  applyUpgrade(type) {
    const check = this.canUpgrade(type);
    if (!check.ok || check.maxed) return false;
    if (type === 'armor') {
      if (!this.consumeKind('scrap', this.upgrades.armor + 1)) return false;
      this.upgrades.armor++;
      return true;
    }
    if (type === 'engine') {
      if (!this.consumeKind('engine_part', this.upgrades.engine + 1)) return false;
      this.upgrades.engine++;
      return true;
    }
    if (type === 'snorkel') {
      if (!this.consumeKind('scrap', 1) || !this.consumeKind('engine_part', 1)) return false;
      this.upgrades.snorkel = 1;
      return true;
    }
    if (!this.consumeKind('scrap', 1) || !this.consumeKind('engine_part', 1)) return false;
    this.upgrades.rack++;
    return true;
  }

  canRepairFault(faultDef) {
    if (!faultDef) return { ok: false, costText: '' };
    const p1 = faultDef.repairItem;
    const p2 = faultDef.repairAlt;
    const n1 = ITEM_CATALOG[p1]?.shortName || p1;
    const n2 = p2 ? ITEM_CATALOG[p2]?.shortName || p2 : '';
    const has1 = this.countAll(p1) >= 1;
    const has2 = Boolean(p2 && this.countAll(p2) >= 1);
    return {
      ok: has1 || has2,
      costText: p2 ? `${n1} または ${n2} ×1` : `${n1} ×1`,
      useKind: has1 ? p1 : has2 ? p2 : null,
    };
  }

  consumeFaultRepair(faultDef) {
    const check = this.canRepairFault(faultDef);
    if (!check.ok || !check.useKind) return false;
    return this.consumeKind(check.useKind, 1);
  }
}
