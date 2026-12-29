/**
 * K-tora travel — Haruka Story & Bond (親密度) Event System
 *
 * Triggered after completing each Day's stage (車中泊・停車語らいイベント).
 * As the player drives further away, the tone shifts from lighthearted road-trip
 * to quiet post-apocalyptic seriousness and deepening intimacy with Haruka.
 */

export function getBondRankLabel(bond) {
  if (bond >= 85) return '♥ かけがえのない相棒';
  if (bond >= 60) return '♥ 深い信頼';
  if (bond >= 35) return '💛 心を許した仲間';
  if (bond >= 15) return '🙂 打ち解けた同乗者';
  return '🤝 旅の始まり';
}

export function getStoryEventForDay(completedDay, bond) {
  if (completedDay === 1) {
    return {
      chapter: '第1幕 — 旧国道パーキングの夕暮れ',
      location: '東京郊外・第3京浜跡',
      mood: 'happy',
      opening:
        '「ふぅ……お疲れさま！ボロボロの軽トラだけど、ちゃんと走ってくれたね。こうして二人で夕焼けを見ながら缶コーヒー飲めるなんて、少し前まで想像もできなかったな」',
      choices: [
        {
          label: '「ハルカが隣でナビしてくれたおかげだよ」',
          bondDelta: 15,
          replyMood: 'happy',
          reply:
            '「えへへ、そう言ってもらえると嬉しいな！……でも本当に、一人じゃこの道は越えられなかったよ。明日もよろしくね、ドライバーさん」',
          rewardText: '親密度 +15 / 体力 +15',
          reward: { hp: 15 },
        },
        {
          label: '「まだ旅は始まったばかり。気を引き締めよう」',
          bondDelta: 8,
          replyMood: 'focused',
          reply:
            '「そうだね、浮かれてる場合じゃないか。ラジオのノイズも強くなってきてるし……明日からはもう少し警戒して進もう」',
          rewardText: '親密度 +8 / 予備弾薬 +6',
          reward: { ammo: 6 },
        },
      ],
    };
  }

  if (completedDay === 2) {
    return {
      chapter: '第2幕 — 雨音とカセットテープ',
      location: '廃墟ドライブイン・車中泊',
      mood: 'worried',
      opening:
        '「……ねぇ。さっき通った町、窓の向こうに人影がひとつもなかったね。雨の音しか聞こえないと、世界に残ってるのが本当に私たちだけみたいで……少しだけ、怖くなっちゃった」',
      choices: [
        {
          label: '「怖い時はカセットを流そう。俺はずっと隣にいる」',
          bondDelta: 18,
          replyMood: 'happy',
          reply:
            '「……うん。あなたの声と、この軽トラのエンジン音を聞いてると不思議と落ち着くんだ。……もう少しだけ、肩を借りてもいい？」',
          rewardText: '親密度 +18 / 体力 +20',
          reward: { hp: 20 },
        },
        {
          label: '「だからこそシンヨコハマまで走り抜こう」',
          bondDelta: 12,
          replyMood: 'focused',
          reply:
            '「……そうだね。止まったら、そのまま錆びついちゃうもんね。大丈夫、明日はもっと険しい峠みたいだけど、一緒なら越えられるよ」',
          rewardText: '親密度 +12 / 燃料 +10%',
          reward: { fuel: 10 },
        },
      ],
    };
  }

  if (completedDay === 3) {
    return {
      chapter: '第3幕 — 霧の峠・二人だけのヘッドライト',
      location: '鳥居峠の展望所',
      mood: 'worried',
      opening:
        '「……ねぇ、正直に話してもいい？FMの短波放送、昨日から同じ録音しか流れてないんだ。もしかしたらシンヨコハマにも、もう誰も残ってないかもしれない……それでも、走る？」',
      choices: [
        {
          label: '「誰もいなくても、ハルカと二人で生きられる場所を探す」',
          bondDelta: 22,
          replyMood: 'surprised',
          reply:
            '「……っ、そんなこと、まっすぐ言われたら泣いちゃうよ。……ありがとう。もし港に誰もいなくても、あなたがハンドルを握ってくれるなら、どこまでだってついていく」',
          rewardText: '親密度 +22 / 車体耐久 +20',
          reward: { hull: 20 },
        },
        {
          label: '「自分の目で確かめるまでは諦めない」',
          bondDelta: 14,
          replyMood: 'focused',
          reply:
            '「……うん、あなたらしいね。その背中を見てるから、私も前を向けるんだ。明日はもっと霧が濃いらしいけど、絶対に辿り着こうね」',
          rewardText: '親密度 +14 / 燃料 +12%',
          reward: { fuel: 12 },
        },
      ],
    };
  }

  if (completedDay === 4) {
    return {
      chapter: '第4幕 — 最後の橋の前夜',
      location: 'ベイブリッジ跡・手前の野営地',
      mood: 'normal',
      opening:
        bond >= 45
          ? '「明日の橋を越えたら、もう元の場所には戻れないね。……ほら、手、冷たいよ。シフトノブ握る手が震えないように、今夜くらいは温めさせて」'
          : '「いよいよ明日が最後の連絡橋だね。敵も天候も、これまでで一番厳しいはず。……ここまで本当にありがとう。明日、必ず越えようね」',
      choices: [
        {
          label: 'ハルカの手をそっと握り返す',
          bondDelta: 25,
          replyMood: 'happy',
          reply:
            '「……あったかい。この狭い軽トラの運転席と助手席が、今の私にとって世界で一番安心できる場所だよ。……明日も、隣で見てるからね」',
          rewardText: '親密度 +25 / 体力全回復',
          reward: { hp: 100 },
        },
        {
          label: '「明日のために軽トラの整備を完璧にしておこう」',
          bondDelta: 15,
          replyMood: 'focused',
          reply:
            '「ふふ、頼もしいな。じゃあ私もライトで手元を照らすね。クラッチもタイヤも万全にして、明日の嵐を突破しよう！」',
          rewardText: '親密度 +15 / 車体耐久 +30',
          reward: { hull: 30 },
        },
      ],
    };
  }

  if (completedDay === 5) {
    return {
      chapter: '第5幕 — 希望の港町・シンヨコハマ',
      location: 'シンヨコハマ港・防波堤',
      mood: 'happy',
      opening:
        bond >= 65
          ? '「見て……港の灯りが本当についてる！……ねえ、ここまで一緒に走ってくれてありがとう。もしよければ、この先のもっと遠い海沿いまで、まだ二人で走ってみない？」'
          : '「やったね！シンヨコハマに本当に辿り着いたよ！……でも、この軽トラならもっと遠くの未踏ルートまで行けそうだね。どうする？」',
      choices: [
        {
          label: '「もちろんだ。ハルカともっと遠くまで走ろう（エンドレス旅へ）」',
          bondDelta: 20,
          replyMood: 'happy',
          reply:
            '「やった！約束だよ！この先の道はもっと険しくなるけど、私たちの軽トラならきっとどこまでも行ける！」',
          rewardText: '親密度 +20 / Day 6〜 エンドレス遠征解放！',
          reward: { fuel: 30, hull: 30, endlessContinue: true },
        },
        {
          label: '「ここで旅を終えてエンディングを迎える」',
          bondDelta: 10,
          replyMood: 'happy',
          reply:
            '「うん、本当にお疲れさま！最高のロードトリップだったよ……絶対に忘れないからね」',
          rewardText: 'シンヨコハマ到達エンディングへ',
          reward: { finishGame: true },
        },
      ],
    };
  }

  // Endless mode (Day 6+) recurring intimate / serious camp events
  const endlessTemplates = [
    {
      chapter: `遠征記録 Day ${completedDay} — 地図にない海岸線`,
      location: `未踏エリア ${completedDay * 42}km 地点`,
      mood: 'normal',
      opening:
        '「もう地図にも載ってない場所まで来ちゃったね。ガソリンも道もどんどん厳しくなってるけど……こうして隣でシフトチェンジの音を聞いてると、不思議と不安じゃないんだ」',
      choices: [
        {
          label: '「この軽トラが動く限り、どこまでも一緒だ」',
          bondDelta: 12,
          replyMood: 'happy',
          reply: '「ふふ、頼りにしてるよ。……ねえ、もう少し近くで星を見ようか」',
          rewardText: '親密度 +12 / 燃料 +15%',
          reward: { fuel: 15 },
        },
        {
          label: '「明日の悪路に備えて早めに休もう」',
          bondDelta: 8,
          replyMood: 'focused',
          reply: '「そうだね。明日はもっと急な坂が待ってそうだし、しっかり体力を回復しておこう！」',
          rewardText: '親密度 +8 / 体力 +25',
          reward: { hp: 25 },
        },
      ],
    },
    {
      chapter: `遠征記録 Day ${completedDay} — 静寂のサービスエリア`,
      location: `廃高速パーキング ${completedDay * 45}km 地点`,
      mood: 'worried',
      opening:
        '「遠くの空が赤く光ってる……先へ進むほど、嵐も変異獣も手強くなってるね。……ねえ、もし明日すごく危ない場面が来ても、絶対に無茶だけはしないでね」',
      choices: [
        {
          label: '「約束する。必ずハルカを守り切る」',
          bondDelta: 15,
          replyMood: 'happy',
          reply: '「……うん。私も、絶対にあなたの隣を離れないから」',
          rewardText: '親密度 +15 / 車体耐久 +25',
          reward: { hull: 25 },
        },
        {
          label: '「4WDとエンブレを駆使して慎重に抜けよう」',
          bondDelta: 10,
          replyMood: 'focused',
          reply: '「プロドライバーの言葉だね！よし、明日も息を合わせて走ろう！」',
          rewardText: '親密度 +10 / 予備弾薬 +8',
          reward: { ammo: 8 },
        },
      ],
    },
  ];
  return endlessTemplates[completedDay % endlessTemplates.length];
}
