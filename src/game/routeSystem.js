const ROUTE_POOL = [
  {
    name: '廃高速・第3京浜跡',
    subtitle: 'ひび割れた高架道路。アップダウンが続く高速区間、略奪者が潜む',
    weather: 'clear',
    weatherLabel: '晴天（夕暮れ）',
    enemyHint: '略奪者',
    enemyTypes: ['raider', 'raider'],
    lootHint: '燃料・弾薬',
    danger: 1,
  },
  {
    name: '霧の鳥居峠',
    subtitle: '苔むした朱色の鳥居が並ぶ急勾配の山道。2速エンブレが頼り',
    weather: 'toxic_fog',
    weatherLabel: '有毒な霧',
    enemyHint: '変異イノシシ',
    enemyTypes: ['boar', 'boar'],
    lootHint: '装甲材・救急',
    danger: 2,
  },
  {
    name: '豪雨のコンビニ廃墟',
    subtitle: '激しい雨が路面を濡らす国道沿い。低速ギアのトラクション注意',
    weather: 'rain',
    weatherLabel: '激しい豪雨',
    enemyHint: '自律セントリー',
    enemyTypes: ['sentry', 'raider'],
    lootHint: '機械部品・弾薬',
    danger: 2,
  },
  {
    name: '崩落トンネル迂回路',
    subtitle: '落石が散乱する険しい旧道。希少な改造パーツが残る',
    weather: 'landslide',
    weatherLabel: '土砂崩れ注意',
    enemyHint: '変異獣＆略奪者',
    enemyTypes: ['boar', 'raider', 'sentry'],
    lootHint: '強化パーツ豊富',
    danger: 3,
  },
  {
    name: '草木に沈む旧国道246',
    subtitle: '傾いた電柱と廃車群。比較的走りやすい生存者ルート',
    weather: 'clear',
    weatherLabel: '薄曇り',
    enemyHint: '変異イノシシ',
    enemyTypes: ['boar', 'raider'],
    lootHint: '燃料・修理キット',
    danger: 1,
  },
  {
    name: '緑霧の旧料金所',
    subtitle: '濃密な毒霧と自動防衛タレットが残る要衝',
    weather: 'toxic_fog',
    weatherLabel: '濃密な毒霧',
    enemyHint: '自律セントリー×2',
    enemyTypes: ['sentry', 'sentry'],
    lootHint: '強化銃身・部品',
    danger: 3,
  },
];

export function generateRouteChoices(day, maxDays) {
  const pool = [...ROUTE_POOL];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const picked = pool.slice(0, 3);
  const baseDist = 440 + day * 65;

  return picked.map((tpl, idx) => {
    const isFinal = day >= maxDays;
    return {
      id: `day${day}_r${idx}`,
      name: isFinal && idx === 0 ? '最終関門・ベイブリッジ跡' : tpl.name,
      subtitle:
        isFinal && idx === 0
          ? '希望の港町・シンヨコハマへ続く最後の連絡橋！'
          : tpl.subtitle,
      weather: tpl.weather,
      weatherLabel: tpl.weatherLabel,
      enemyHint: tpl.enemyHint,
      enemyTypes:
        day >= 3 && tpl.enemyTypes.length < 3
          ? [...tpl.enemyTypes, day % 2 === 0 ? 'sentry' : 'raider']
          : [...tpl.enemyTypes],
      lootHint: tpl.lootHint,
      distance: baseDist + idx * 45,
      danger: tpl.danger,
    };
  });
}
