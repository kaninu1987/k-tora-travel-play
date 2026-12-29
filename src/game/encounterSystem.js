let encounterSeq = 0;

export function createRoadEncounter(kind, day) {
  if (kind === 'wandering_merchant') return createMerchantEncounter(day);
  encounterSeq++;
  const id = `enc_${day}_${encounterSeq}`;

  if (kind === 'boar_herd') {
    return {
      id,
      kind,
      badge: '🐗 野生動物との遭遇',
      title: 'ミュータントイノシシの群れが道路を横断！',
      description:
        '草むらから巨大なミュータントイノシシの群れが飛び出し、道路の中央でこちらを威嚇している。近くには彼らが荒らした救援物資の箱が見える。',
      harukaLine:
        'うわっ、イノシシの群れだよ！降りて迎撃して物資を取るか、それとも一気に突き抜ける！？',
      harukaMood: 'surprised',
      options: [
        {
          id: 'fight',
          label: '🔫 サイドBを引いて降り、迎撃する',
          hint: 'FPS戦闘へ移行・撃破で弾薬＆物資クレート獲得',
          style: 'primary',
        },
        {
          id: 'ram',
          label: '🚛 クラクション＆フルスロットルで突破',
          hint: '車体ダメージの危険あり（装甲強化で軽減）・スコア+90',
          style: 'danger',
        },
        {
          id: 'detour',
          label: '↩ 路肩の草地を大きく迂回する',
          hint: '燃料 -8% 消費して安全に回避',
          style: 'neutral',
        },
      ],
    };
  }

  if (kind === 'raider_roadblock') {
    return {
      id,
      kind,
      badge: '⚠ 略奪者の待ち伏せ',
      title: '略奪者の簡易バリケードが道を塞いでいる！',
      description:
        '錆びたパイロンと岩で組まれた即席の検問だ。物陰から武装した略奪者たちが軽トラを狙って飛び出してきた！バリケード裏には奪った物資が積まれている。',
      harukaLine:
        'まずい、略奪者のバリケードだよ！正面突破は危険だけど、倒せばいいパーツが手に入るかも…どうする！？',
      harukaMood: 'worried',
      options: [
        {
          id: 'fight',
          label: '🔫 停車して降り、略奪者を制圧する',
          hint: 'FPS戦闘へ移行・勝利で豪華物資クレート×2獲得',
          style: 'primary',
        },
        {
          id: 'ram',
          label: '💥 バリケードを軽トラで強行突破！',
          hint: '車体ダメージあり（装甲強化で軽減）・スコア+120',
          style: 'danger',
        },
        {
          id: 'detour',
          label: '↩ 脇道のダートコースへ迂回する',
          hint: '燃料 -10% 消費して戦闘を回避',
          style: 'neutral',
        },
      ],
    };
  }

  if (kind === 'abandoned_gas_station') {
    return {
      id,
      kind,
      badge: '⛽ 廃墟のセルフ給油所',
      title: '地下タンクにまだガソリンが残っていそうだ！',
      description:
        '傾いたキャノピーの下に手動ポンプが残っている。満タン近くまで汲み上げられそうだが、ポンプのギシギシいう音に変異獣が寄ってくるかもしれない。',
      harukaLine:
        '見て、手動ポンプがまだ生きてるよ！思い切ってたっぷり給油する？それとも控えめに済ませる？',
      harukaMood: 'happy',
      options: [
        {
          id: 'fight',
          label: '⛽ ポンプ全開で満タン給油する（リスクあり）',
          hint: '燃料 +45% 回復・ただし騒音で変異獣が出現しFPS戦闘へ！',
          style: 'primary',
        },
        {
          id: 'ram',
          label: '🔧 静かに少量だけ抜き取ってすぐ出発',
          hint: '安全に燃料 +22% 回復・スコア+60',
          style: 'neutral',
        },
        {
          id: 'detour',
          label: '🛣 念のため立ち寄らず通過する',
          hint: 'ノーリスク・そのまま走行継続',
          style: 'neutral',
        },
      ],
    };
  }

  if (kind === 'stranded_survivor') {
    return {
      id,
      kind,
      badge: '🤝 路肩の旅人トレーダー',
      title: '壊れたバンを修理中の生存者が手を振っている',
      description:
        '「おっ、走る軽トラとは珍しいな！こっちは弾薬とガソリンが心許なくてな。少し分けてくれるなら、とっておきの軽トラ用パーツや修理を譲るぜ！」',
      harukaLine:
        'わっ、他の生存者さんだ！友好的な人みたいだよ、物資を交換してみる？',
      harukaMood: 'happy',
      options: [
        {
          id: 'fight',
          label: '⚙️ 燃料を15%分けて「機械部品＋装甲材」を貰う',
          hint: '燃料 -15% → 荷台に機械部品＆装甲材を追加・スコア+110',
          style: 'primary',
        },
        {
          id: 'ram',
          label: '🔧 予備弾薬を8発分けて車体をフル整備してもらう',
          hint: '予備弾薬 -8発 → 車体耐久 +45 & 体力 +30 回復',
          style: 'neutral',
        },
        {
          id: 'detour',
          label: '👋 挨拶だけして先を急ぐ',
          hint: '消費なし・情報交換でスコア+45',
          style: 'neutral',
        },
      ],
    };
  }

  return {
    id,
    kind: 'mutant_scavengers',
    badge: '🐾 廃車と変異獣の遭遇',
    title: '路肩の廃車トラックに群がる変異獣！',
    description:
      '横転した輸送車の周りで、ミュータント化した野生動物と自律セントリーが睨み合っている。荷台からはまだ使えそうな燃料缶やスクラップがこぼれ落ちている。',
    harukaLine:
      '見て、路肩の廃車にまだ物資が残ってるよ！ちょっと危険そうだけど、降りて回収してみる？',
    harukaMood: 'focused',
    options: [
      {
        id: 'fight',
        label: '🔫 降りて敵を片付け、物資を回収する',
        hint: 'FPS戦闘へ移行・燃料＆修理パーツ獲得のチャンス',
        style: 'primary',
      },
      {
        id: 'ram',
        label: '💨 隙を見てクラクションで威嚇・通過',
        hint: '軽微な接触リスクあり・鉄クズ +20 拾得',
        style: 'danger',
      },
      {
        id: 'detour',
        label: '🛣 無理せずそのまま走り抜ける',
        hint: 'ノーダメージ・燃料消費なしで安全通過',
        style: 'neutral',
      },
    ],
  };
}

export function createMerchantEncounter(day) {
  encounterSeq++;
  return {
    id: `enc_merch_${day}_${encounterSeq}`,
    kind: 'wandering_merchant',
    badge: '🚚 流浪の行商人・移動整備トラック',
    title: '荷台にパーツを満載した行商人がランプを灯している',
    description:
      '「よう！軽トラ乗りか、いい目をしてるな。余った物資や部品を鉄クズで買い取るぜ。燃料・修理・強化パーツも揃ってるから、荷台を見せてみな！」',
    harukaLine:
      'わっ、移動整備の行商人さんだ！拾ったものを売って、改造パーツやガソリンを買えるよ！',
    harukaMood: 'happy',
    options: [
      {
        id: 'fight',
        label: '🚚 荷台を見せて売買＆整備する（商人ショップを開く）',
        hint: '回収アイテムの売却・燃料/修理/改造パーツ購入・そのまま軽トラ改造が可能',
        style: 'primary',
      },
      {
        id: 'ram',
        label: '🔧 おまかせ給油＆クイック整備を頼む（鉄クズ 35）',
        hint: '鉄クズ 35 を支払い、燃料 +40% & 車体耐久 +35 回復',
        style: 'neutral',
      },
      {
        id: 'detour',
        label: '👋 また今度と手を振って出発する',
        hint: '消費なし・そのまま走行継続',
        style: 'neutral',
      },
    ],
  };
}

export function pickRandomEncounterKind(day, usedKinds) {
  const all = [
    'wandering_merchant',
    'boar_herd',
    'raider_roadblock',
    'mutant_scavengers',
    'abandoned_gas_station',
    'stranded_survivor',
  ];
  const unused = all.filter((k) => !usedKinds.has(k));
  const pool = unused.length > 0 ? unused : all;
  const idx = Math.floor((Math.random() * pool.length + day * 0.19) % pool.length);
  return pool[idx];
}
