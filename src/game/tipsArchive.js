/**
 * Persistent Tips Archive (一度見たTipsの自動記録＆振り返り機能)
 * Unlocks tips automatically the first time a player experiences a mechanic or alert,
 * and saves unlocked IDs in localStorage so players can review them anytime with [H].
 */

const TIPS_STORAGE_KEY = 'ktora_unlocked_tips_v1';

export const TIPS_CATALOG = [
  {
    id: 'shift_shock',
    category: '5MT運転',
    icon: '⚡',
    title: 'シフトショックとは？',
    body: 'シフトダウン（例：4速→2速）で、タイヤの回転に対してエンジン回転数が低すぎるままクラッチを繋ぐと「ガクンッ！」と大きな衝撃が発生します。クラッチを切っている間にアクセルを軽く「フォン！」と吹かしてから繋ぐ（回転合わせ）と衝撃ゼロで滑らかに減速できます。',
  },
  {
    id: 'rev_match',
    category: '5MT運転',
    icon: '✨',
    title: '回転合わせ（ブリッピング）成功のコツ',
    body: 'シフトダウン時にクラッチを踏みながら一瞬アクセルを吹かして回転数を合わせて繋ぐと「回転合わせ成功！」となり、クラッチ温度が冷却されます。下り坂やカーブ手前で決めると最高に気持ちいいテクニックです。',
  },
  {
    id: 'overrev',
    category: '5MT運転',
    icon: '⚠',
    title: 'オーバーレブ（過回転）に注意',
    body: '高速走行中にうっかり1速や2速へ入れるとエンジン回転数がレッドゾーン（7,500 RPM超）を振り切り、エンジンと車体にダメージが入ります。十分にブレーキで減速してから低いギアへ落としましょう。',
  },
  {
    id: 'gear_grind',
    category: '5MT運転',
    icon: '⚙️',
    title: 'ギア鳴り（ガリッ！）とクラッチ操作',
    body: 'リアルMTモードでは、クラッチを62%以上踏み込まないとギアが噛み合わず「ガリッ！」と弾かれます。PCは [Space]、パッドは右スティックをしっかり下へ倒しながら [RB/LB] で変速しましょう（簡易シーケンシャルでは自動クラッチになります）。',
  },
  {
    id: 'hill_start',
    category: '5MT運転',
    icon: '⛰️',
    title: '坂道発進の極意（半クラ＋サイドB）',
    body: '①サイドブレーキON [B] → ②1速へ入れる → ③半クラッチ（PCは [C] 固定、パッドは右スティック半分下）＋アクセルで2,500 RPM前後へ → ④「半クラ圧」ゲージが伸びたら [B] を解除してクラッチをゆっくり離すと、1ミリもずり落ちず発進できます！',
  },
  {
    id: 'engine_brake',
    category: '5MT運転',
    icon: '🛑',
    title: '下り坂のエンジンブレーキ',
    body: '長い下り坂で2速〜3速に入れてアクセルを離すと、エンジンの抵抗で安定して減速できます。フットブレーキだけに頼らずエンブレを併用しましょう。',
  },
  {
    id: 'mud_4wd',
    category: '悪路走破',
    icon: '🟤',
    title: 'ぬかるみ脱出＆4WD切替',
    body: 'ぬかるみで2WDのままアクセル全開にするとタイヤが空転してズブズブ沈み込みます。画面下の「4WD」スイッチ（PC:[G] / パッド:[十字▲]）をONにし、1〜2速＋ハーフアクセルでじわっと進みましょう。ハマったら「1速前進 ↔ R後退」の揺すり（ロッキング）で脱出できます！',
  },
  {
    id: 'flood_snorkel',
    category: '悪路走破',
    icon: '🌊',
    title: '冠水エリアのウォーターハンマー対策',
    body: '水深50cmを超えるとエアクリーナーから水を吸い込み、水没エンスト（ウォーターハンマー）を起こします。浅い路肩を低速で抜けるか、荷台改造で「シュノーケル」を装着すると限界水深が95cmまで大幅に広がります！',
  },
  {
    id: 'weapons_3',
    category: 'FPS戦闘',
    icon: '🔫',
    title: '8種の銃器・レアリティ＆4種の弾薬',
    body: '胸ホルスターには銃を1丁だけ装備でき、余剰銃は荷台 [I]（パッド[十字◀]）から入れ替えられます。弾薬は「🔫拳銃/SMG弾・💥12G散弾・🎯.308ライフル弾・⚡.44マグナム重弾」の4種類のみ。初期装備は並品リボルバーのみですが、大型廃墟の奥や行商人から良品〜伝説(★★★★)の強力な銃器を入手できます！',
  },
  {
    id: 'roadside_events',
    category: '探索',
    icon: '🛣️',
    title: '路肩のリアルタイムイベント',
    body: '道中では行商人トラック・廃墟給油所・バリケード・生存者キャンプなどが3D空間にそのまま出現します。停車して降りて探索するもよし、無視して走り抜けるもよし、状況を見て自由に判断しましょう！',
  },
  {
    id: 'survivor_trap',
    category: '探索・警戒',
    icon: '🎭',
    title: '生存者遭遇の「罠（待ち伏せ）」に警戒！',
    body: '路肩で手を振っている生存者は、友好的な旅人の場合もあれば、軽トラを狙う略奪者の「おとり（罠）」の場合もあります！近づく時はいつでも撃てるように銃を構えておくか、怪しいと思ったら軽トラで急発進して離脱しましょう。',
  },
  {
    id: 'cargo_merchant',
    category: '整備・改造',
    icon: '📦',
    title: '3D荷台パズル・行商人・軽トラ改造',
    body: '[I]（パッド[十字◀]）で荷台を真上から見ながらアイテムを整理できます。「強化バレル」は荷台に積んでおくだけで全銃器の威力が+40%！余った物資は行商人に売って鉄クズに換え、燃料補給や軽トラ改造に活かしましょう。',
  },
];

export class TipsArchive {
  constructor() {
    this.unlocked = new Set();
    this.unreadCount = 0;
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(TIPS_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) {
          for (const id of arr) this.unlocked.add(id);
        }
      }
    } catch {
      // ignore storage errors
    }
  }

  save() {
    try {
      localStorage.setItem(TIPS_STORAGE_KEY, JSON.stringify([...this.unlocked]));
    } catch {
      // ignore storage errors
    }
  }

  unlock(id) {
    const tip = TIPS_CATALOG.find((t) => t.id === id);
    if (!tip || this.unlocked.has(id)) return null;
    this.unlocked.add(id);
    this.unreadCount++;
    this.save();
    return tip;
  }

  markAllRead() {
    this.unreadCount = 0;
  }

  getList() {
    return TIPS_CATALOG.map((tip) => ({
      ...tip,
      unlocked: this.unlocked.has(tip.id),
    }));
  }

  getUnlockedCount() {
    return this.unlocked.size;
  }

  getTotalCount() {
    return TIPS_CATALOG.length;
  }
}
