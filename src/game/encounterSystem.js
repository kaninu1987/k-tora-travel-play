let encounterSeq = 0;

export function createRoadEncounter(kind, day) {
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
        hint: '軽微な接触リスクあり・スコア+70',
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

export function pickRandomEncounterKind(day, usedKinds) {
  const all = ['boar_herd', 'raider_roadblock', 'mutant_scavengers'];
  const unused = all.filter((k) => !usedKinds.has(k));
  const pool = unused.length > 0 ? unused : all;
  const idx = Math.floor((Math.random() * pool.length + day * 0.17) % pool.length);
  return pool[idx];
}
