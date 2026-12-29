/**
 * 3-tier Difficulty & Day-by-Day Escalation Config
 */

export const DIFFICULTY_PRESETS = {
  easy: {
    id: 'easy',
    label: '旅人 (EASY)',
    shortLabel: 'EASY',
    desc: '燃費ゆるめ・敵弱め・悪路少なめ（観光＆MT練習向け）',
    fuelMult: 0.72,
    enemyHpMult: 0.78,
    enemyDmgMult: 0.72,
    slopeMult: 0.85,
    hazardMult: 0.75,
    scoreMult: 0.85,
  },
  normal: {
    id: 'normal',
    label: '運び屋 (NORMAL)',
    shortLabel: 'NORMAL',
    desc: '標準サバイバル（4WD・エンブレ・荷台改造が活きる）',
    fuelMult: 1.0,
    enemyHpMult: 1.0,
    enemyDmgMult: 1.0,
    slopeMult: 1.0,
    hazardMult: 1.0,
    scoreMult: 1.0,
  },
  hard: {
    id: 'hard',
    label: '終末プロ (HARD)',
    shortLabel: 'HARD',
    desc: 'シビアな燃費・急勾配＆落石増・強敵（高スコア倍率）',
    fuelMult: 1.32,
    enemyHpMult: 1.3,
    enemyDmgMult: 1.35,
    slopeMult: 1.24,
    hazardMult: 1.45,
    scoreMult: 1.4,
  },
};

/**
 * Progressive Day Escalation (Day 1 -> 5 -> Endless Day 6+)
 */
export function getDayEscalation(day, difficultyId = 'normal') {
  const diff = DIFFICULTY_PRESETS[difficultyId] ?? DIFFICULTY_PRESETS.normal;
  const d = Math.max(1, day);
  return {
    difficulty: diff,
    slopeAmpMult: (0.78 + Math.min(1.4, (d - 1) * 0.17)) * diff.slopeMult,
    rockCountMult: (0.7 + Math.min(1.6, (d - 1) * 0.22)) * diff.hazardMult,
    puddleCountMult: (0.8 + Math.min(1.5, (d - 1) * 0.18)) * diff.hazardMult,
    enemyHpMult: (0.88 + (d - 1) * 0.14) * diff.enemyHpMult,
    enemyDmgMult: (0.85 + (d - 1) * 0.12) * diff.enemyDmgMult,
    fuelMult: diff.fuelMult * (1 + Math.max(0, d - 5) * 0.05),
    scoreMult: diff.scoreMult * (1 + (d - 1) * 0.1),
  };
}
