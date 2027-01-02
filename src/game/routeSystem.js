/**
 * Multi-Biome Expedition Route Generator (v6.0)
 *
 * 4 Distinct Biomes with different off-road freedom, terrain, events, and hazards:
 *  - mountain_pass (山道・峠道): Winding mountain road, steep forested banks, rockfalls, mud bogs
 *  - plains        (荒野の平地): Wide open overgrown plains — FREE off-road shortcuts & exploring!
 *  - desert        (乾いた砂漠): Golden sand dunes, cacti/wrecks — WIDE off-road sand flats (4WD shines!)
 *  - ruined_city   (廃墟の市街地): Broken concrete avenues, large multi-room buildings, raiders & turrets!
 */

export const BIOME_META = {
  mountain_pass: {
    id: 'mountain_pass',
    label: '🏔 山道・峠道',
    offroadHint: '分岐路探索・急勾配',
    offroadFreedom: false,
  },
  plains: {
    id: 'plains',
    label: '🌾 荒野の平地',
    offroadHint: 'オフロード自由走行OK!',
    offroadFreedom: true,
  },
  desert: {
    id: 'desert',
    label: '🏜 乾いた砂漠',
    offroadHint: '砂地ショートカット可(4WD推奨)',
    offroadFreedom: true,
  },
  ruined_city: {
    id: 'ruined_city',
    label: '🏚 廃墟の市街地',
    offroadHint: '大型建物多数・略奪者注意',
    offroadFreedom: false,
  },
};

const ROUTE_POOL = [
  {
    name: '草木に沈む広野・旧国道246',
    subtitle: '見晴らしの良い荒野の平地。舗装路を外れて草原をショートカットすることも可能！',
    biome: 'plains',
    weather: 'clear',
    weatherLabel: '晴天（夕暮れ）',
    enemyHint: '変異イノシシ群',
    enemyTypes: ['boar', 'boar', 'raider'],
    lootHint: 'オイル・燃料・修理工具',
    danger: 1,
  },
  {
    name: '乾いた赤砂漠・旧沿岸干拓路',
    subtitle: '砂丘と廃車が点在する広大な砂漠地帯。4WDなら砂地オフロードを自在に突っ切れる！',
    biome: 'desert',
    weather: 'clear',
    weatherLabel: '砂塵・晴天',
    enemyHint: '野良イノシシ＆略奪者',
    enemyTypes: ['boar', 'raider', 'boar'],
    lootHint: 'オイル・機械部品',
    danger: 2,
  },
  {
    name: '霧の鳥居峠・くねくね山道',
    subtitle: '急カーブと分かれ道が連続する険しい山岳峠。2速エンブレと4WD、建物探索が命綱',
    biome: 'mountain_pass',
    weather: 'toxic_fog',
    weatherLabel: '有毒な霧',
    enemyHint: '変異イノシシ＆略奪者',
    enemyTypes: ['boar', 'boar', 'raider'],
    lootHint: '装甲材・オイル・救急',
    danger: 2,
  },
  {
    name: '豪雨の廃墟市街・旧商店街通り',
    subtitle: '複数の部屋を持つ大型廃墟ビルが並ぶ市街地。奥の部屋にオイルや希少パーツが眠る',
    biome: 'ruined_city',
    weather: 'rain',
    weatherLabel: '激しい豪雨',
    enemyHint: '略奪者＆自律セントリー',
    enemyTypes: ['raider', 'sentry', 'raider'],
    lootHint: '大型建物・部品豊富',
    danger: 3,
  },
  {
    name: '落石の渓谷・旧県道ワインディング',
    subtitle: '曲がりくねった山道に落石とぬかるみ。分かれ道の先に思わぬ廃工場か罠が待つ',
    biome: 'mountain_pass',
    weather: 'landslide',
    weatherLabel: '土砂崩れ注意',
    enemyHint: '変異獣＆セントリー',
    enemyTypes: ['boar', 'raider', 'sentry'],
    lootHint: '強化パーツ・燃料',
    danger: 3,
  },
  {
    name: '灼熱の砂漠廃墟・旧物流バイパス',
    subtitle: '果てしない砂原と崩れた倉庫群。道なき砂丘を走れば遠回りのカーブをショートカットできる',
    biome: 'desert',
    weather: 'landslide',
    weatherLabel: '乾燥・強風',
    enemyHint: '略奪者＆イノシシ',
    enemyTypes: ['raider', 'boar', 'sentry'],
    lootHint: 'オイル・燃料・強化銃身',
    danger: 2,
  },
  {
    name: '緑霧の旧都心・環状アベニュー',
    subtitle: '濃密な毒霧に沈む廃墟ビル街。路地裏の分岐と大型建物の探索が突破のカギ',
    biome: 'ruined_city',
    weather: 'toxic_fog',
    weatherLabel: '濃密な毒霧',
    enemyHint: '自律セントリー×2',
    enemyTypes: ['sentry', 'raider', 'sentry'],
    lootHint: '希少パーツ・オイル',
    danger: 3,
  },
  {
    name: '夕焼けの草原街道・旧牧場ライン',
    subtitle: '広大な草原を蛇行する旧道。オフロードを駆けて点在する納屋やガレージを探索しよう',
    biome: 'plains',
    weather: 'rain',
    weatherLabel: 'にわか雨',
    enemyHint: '変異イノシシ群',
    enemyTypes: ['boar', 'boar', 'boar'],
    lootHint: '燃料・オイル・救急',
    danger: 1,
  },
];

export function generateRouteChoices(day, maxDays) {
  // Always offer 3 distinct biomes so the player can choose Plains/Desert/Mountain/City!
  const byBiome = {
    plains: ROUTE_POOL.filter((r) => r.biome === 'plains'),
    desert: ROUTE_POOL.filter((r) => r.biome === 'desert'),
    mountain_pass: ROUTE_POOL.filter((r) => r.biome === 'mountain_pass'),
    ruined_city: ROUTE_POOL.filter((r) => r.biome === 'ruined_city'),
  };
  const biomeOrder = ['plains', 'desert', 'mountain_pass', 'ruined_city'];
  for (let i = biomeOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [biomeOrder[i], biomeOrder[j]] = [biomeOrder[j], biomeOrder[i]];
  }
  const pickedBiomes = biomeOrder.slice(0, 3);
  const picked = pickedBiomes.map((b) => {
    const arr = byBiome[b];
    return arr[Math.floor(Math.random() * arr.length)];
  });

  // Longer, richer winding expeditions (860m on Day 1 -> 1340m+ by Day 5)
  const baseDist = 760 + day * 115;

  return picked.map((tpl, idx) => {
    const isFinal = day >= maxDays;
    const bMeta = BIOME_META[tpl.biome] || BIOME_META.mountain_pass;
    const dayEnemyHint =
      day >= 5
        ? `${tpl.enemyHint}＋霧の奇形追跡者・重装兵`
        : day >= 4
          ? `${tpl.enemyHint}＋重装ジャガーノート`
          : day >= 3
            ? `${tpl.enemyHint}＋自律タレット`
            : day >= 2
              ? `${tpl.enemyHint}＋変異野犬`
              : tpl.enemyHint;

    return {
      id: `day${day}_r${idx}`,
      name: isFinal && idx === 0 ? '最終関門・廃墟ベイエリア大通り' : tpl.name,
      subtitle:
        isFinal && idx === 0
          ? '希望の港町・シンヨコハマへ続く最後の長距離ロード！大型廃墟からオイルと希少武器をかき集めろ！'
          : tpl.subtitle,
      biome: isFinal && idx === 0 ? 'ruined_city' : tpl.biome,
      biomeLabel: isFinal && idx === 0 ? BIOME_META.ruined_city.label : bMeta.label,
      offroadHint: isFinal && idx === 0 ? BIOME_META.ruined_city.offroadHint : bMeta.offroadHint,
      weather: tpl.weather,
      weatherLabel: tpl.weatherLabel,
      enemyHint: dayEnemyHint,
      enemyTypes:
        day >= 5
          ? [...tpl.enemyTypes, 'heavy_raider', 'stalker']
          : day >= 4
            ? [...tpl.enemyTypes, 'heavy_raider']
            : day >= 3
              ? [...tpl.enemyTypes, 'sentry']
              : day >= 2
                ? [...tpl.enemyTypes, 'hound']
                : [...tpl.enemyTypes],
      lootHint: tpl.lootHint,
      distance: baseDist + idx * 75,
      danger: tpl.danger,
    };
  });
}
