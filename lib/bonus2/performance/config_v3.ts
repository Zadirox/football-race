import type { Criterion, NormalizedPlayerMatchStats, PerformanceRulesConfig, PositionRuleSet } from './types';

function n(stats: NormalizedPlayerMatchStats, key: keyof NormalizedPlayerMatchStats): number | null {
  const v = stats[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function ge(field: keyof NormalizedPlayerMatchStats, threshold: number): (stats: NormalizedPlayerMatchStats) => boolean | null {
  return (stats) => {
    const v = n(stats, field);
    if (v === null) return null;
    return v >= threshold;
  };
}

function and(...tests: Array<(stats: NormalizedPlayerMatchStats) => boolean | null>): (stats: NormalizedPlayerMatchStats) => boolean | null {
  return (stats) => {
    let hasUnknown = false;
    for (const t of tests) {
      const r = t(stats);
      if (r === false) return false;
      if (r === null) hasUnknown = true;
    }
    return hasUnknown ? null : true;
  };
}

function or(...tests: Array<(stats: NormalizedPlayerMatchStats) => boolean | null>): (stats: NormalizedPlayerMatchStats) => boolean | null {
  return (stats) => {
    let hasUnknown = false;
    for (const t of tests) {
      const r = t(stats);
      if (r === true) return true;
      if (r === null) hasUnknown = true;
    }
    return hasUnknown ? null : false;
  };
}

function cleanSheet60(stats: NormalizedPlayerMatchStats): boolean | null {
  const min = n(stats, 'minutesPlayed');
  const gc = n(stats, 'goalsConceded');
  if (min === null || gc === null) return null; // confirmed semantics required
  return min >= 60 && gc === 0;
}

function c(id: string, label: string, fields: string[], test: (stats: NormalizedPlayerMatchStats) => boolean | null): Criterion {
  return { id, label, fields, test };
}

// Universal x1 (unchanged): rating>=5.9 OR goals>=1 OR assists>=1 OR saves>=3 OR tacklesWon>=2
const universalX1: Criterion[] = [
  c('x1_rating_5_9', 'Рейтинг >= 5.9', ['rating'], ge('rating', 5.9)),
  c('x1_goals_1', 'Голы >= 1', ['goals'], ge('goals', 1)),
  c('x1_assists_1', 'Голевые передачи >= 1', ['assists'], ge('assists', 1)),
  c('x1_saves_3', 'Сейвы >= 3', ['saves'], ge('saves', 3)),
  c('x1_tackles_won_2', 'Успешные отборы >= 2', ['tacklesWon'], ge('tacklesWon', 2)),
];

const gk: PositionRuleSet = {
  position: 'GK',
  x1: universalX1,
  x1_5: [
    c('GK3_x15_saves_5', 'Сейвы >= 5', ['saves'], ge('saves', 5)),
    c('GK3_x15_saves_3_rating_7_3', 'Сейвы >= 3 и рейтинг >= 7.3', ['saves', 'rating'], and(ge('saves', 3), ge('rating', 7.3))),
    c('GK3_x15_pen_saved_1', 'Отражённый пенальти >= 1', ['penaltiesSaved'], ge('penaltiesSaved', 1)),
    c('GK3_x15_cleansheet60_rating_7_2', 'Сухой матч (60+ мин) и рейтинг >= 7.2', ['minutesPlayed', 'goalsConceded', 'rating'], and(cleanSheet60, ge('rating', 7.2))),
    c('GK3_x15_rating_7_7', 'Рейтинг >= 7.7', ['rating'], ge('rating', 7.7)),
  ],
  x2: [
    c('GK3_x2_saves_7', 'Сейвы >= 7', ['saves'], ge('saves', 7)),
    c('GK3_x2_saves_5_rating_8_0', 'Сейвы >= 5 и рейтинг >= 8.0', ['saves', 'rating'], and(ge('saves', 5), ge('rating', 8.0))),
    c('GK3_x2_pen_saved_1_rating_7_5', 'Отражённый пенальти >= 1 и рейтинг >= 7.5', ['penaltiesSaved', 'rating'], and(ge('penaltiesSaved', 1), ge('rating', 7.5))),
    c('GK3_x2_cleansheet60_rating_8_0', 'Сухой матч (60+ мин) и рейтинг >= 8.0', ['minutesPlayed', 'goalsConceded', 'rating'], and(cleanSheet60, ge('rating', 8.0))),
    c('GK3_x2_rating_8_5', 'Рейтинг >= 8.5', ['rating'], ge('rating', 8.5)),
  ],
};

const def: PositionRuleSet = {
  position: 'DEF',
  x1: universalX1,
  x1_5: [
    c('DEF3_x15_tackles_3_interceptions_2', 'Успешные отборы >= 3 и перехваты >= 2', ['tacklesWon', 'interceptions'], and(ge('tacklesWon', 3), ge('interceptions', 2))),
    c('DEF3_x15_clearances_6_rating_7_0', 'Выносы >= 6 и рейтинг >= 7.0', ['clearances', 'rating'], and(ge('clearances', 6), ge('rating', 7.0))),
    c('DEF3_x15_goal_or_assist', 'Гол >= 1 или голевая передача >= 1', ['goals', 'assists'], or(ge('goals', 1), ge('assists', 1))),
    c('DEF3_x15_cleansheet60_rating_7_3', 'Сухой матч (60+ мин) и рейтинг >= 7.3', ['minutesPlayed', 'goalsConceded', 'rating'], and(cleanSheet60, ge('rating', 7.3))),
    c('DEF3_x15_rating_7_7', 'Рейтинг >= 7.7', ['rating'], ge('rating', 7.7)),
  ],
  x2: [
    c('DEF3_x2_tackles_5_interceptions_2', 'Успешные отборы >= 5 и перехваты >= 2', ['tacklesWon', 'interceptions'], and(ge('tacklesWon', 5), ge('interceptions', 2))),
    c('DEF3_x2_clearances_8_rating_7_8', 'Выносы >= 8 и рейтинг >= 7.8', ['clearances', 'rating'], and(ge('clearances', 8), ge('rating', 7.8))),
    c('DEF3_x2_goal_and_cleansheet60', 'Гол >= 1 и сухой матч (60+ мин)', ['goals', 'minutesPlayed', 'goalsConceded'], and(ge('goals', 1), cleanSheet60)),
    c('DEF3_x2_cleansheet60_rating_8_0', 'Сухой матч (60+ мин) и рейтинг >= 8.0', ['minutesPlayed', 'goalsConceded', 'rating'], and(cleanSheet60, ge('rating', 8.0))),
    c('DEF3_x2_rating_8_5', 'Рейтинг >= 8.5', ['rating'], ge('rating', 8.5)),
  ],
};

const mid: PositionRuleSet = {
  position: 'MID',
  x1: universalX1,
  x1_5: [
    c('MID3_x15_goal_or_assist_rating_7_0', '(Гол >= 1 или голевая передача >= 1) и рейтинг >= 7.0', ['goals', 'assists', 'rating'], and(or(ge('goals', 1), ge('assists', 1)), ge('rating', 7.0))),
    c('MID3_x15_keypasses_3', 'Ключевые пасы >= 3', ['keyPasses'], ge('keyPasses', 3)),
    c('MID3_x15_dribbles_3_rating_7_0', 'Успешные обводки >= 3 и рейтинг >= 7.0', ['dribblesWon', 'rating'], and(ge('dribblesWon', 3), ge('rating', 7.0))),
    c('MID3_x15_tackles_4', 'Успешные отборы >= 4', ['tacklesWon'], ge('tacklesWon', 4)),
    c('MID3_x15_rating_7_7', 'Рейтинг >= 7.7', ['rating'], ge('rating', 7.7)),
  ],
  x2: [
    c('MID3_x2_goal_contributions_2', '(Голы + голевые передачи) >= 2', ['goals', 'assists'], (stats) => {
      const g = n(stats, 'goals');
      const a = n(stats, 'assists');
      if (g === null || a === null) return null;
      return (g + a) >= 2;
    }),
    c('MID3_x2_keypasses_5', 'Ключевые пасы >= 5', ['keyPasses'], ge('keyPasses', 5)),
    c('MID3_x2_goal_or_assist_and_keypasses_3', '(Гол >= 1 или голевая передача >= 1) и ключевые пасы >= 3', ['goals', 'assists', 'keyPasses'], and(or(ge('goals', 1), ge('assists', 1)), ge('keyPasses', 3))),
    c('MID3_x2_tackles_5_rating_8_0', 'Успешные отборы >= 5 и рейтинг >= 8.0', ['tacklesWon', 'rating'], and(ge('tacklesWon', 5), ge('rating', 8.0))),
    c('MID3_x2_rating_8_5', 'Рейтинг >= 8.5', ['rating'], ge('rating', 8.5)),
  ],
};

const fwd: PositionRuleSet = {
  position: 'FWD',
  x1: universalX1,
  x1_5: [
    c('FWD3_x15_goal_1', 'Гол >= 1', ['goals'], ge('goals', 1)),
    c('FWD3_x15_assist_1_rating_7_0', 'Голевая передача >= 1 и рейтинг >= 7.0', ['assists', 'rating'], and(ge('assists', 1), ge('rating', 7.0))),
    c('FWD3_x15_shots_on_target_3', 'Удары в створ >= 3', ['shotsOnTarget'], ge('shotsOnTarget', 3)),
    c('FWD3_x15_dribbles_3_rating_7_0', 'Успешные обводки >= 3 и рейтинг >= 7.0', ['dribblesWon', 'rating'], and(ge('dribblesWon', 3), ge('rating', 7.0))),
    c('FWD3_x15_rating_7_7', 'Рейтинг >= 7.7', ['rating'], ge('rating', 7.7)),
  ],
  x2: [
    c('FWD3_x2_goals_2', 'Голы >= 2', ['goals'], ge('goals', 2)),
    c('FWD3_x2_goal_1_assist_1', 'Гол >= 1 и голевая передача >= 1', ['goals', 'assists'], and(ge('goals', 1), ge('assists', 1))),
    c('FWD3_x2_shots_on_target_5_rating_7_5', 'Удары в створ >= 5 и рейтинг >= 7.5', ['shotsOnTarget', 'rating'], and(ge('shotsOnTarget', 5), ge('rating', 7.5))),
    c('FWD3_x2_assists_2', 'Голевые передачи >= 2', ['assists'], ge('assists', 2)),
    c('FWD3_x2_rating_8_5', 'Рейтинг >= 8.5', ['rating'], ge('rating', 8.5)),
  ],
};

export const B4_PERFORMANCE_RULES_V3: PerformanceRulesConfig = {
  version: 'b4_performance_v3',
  label: 'B4 Performance System v3 (owner-approved criteria, dry-run)',
  status: 'dry_run',
  notes: [
    'Критерии согласованы владельцем в задаче B4 (2026-04-06). Статус dry_run до подтверждения итогов DB/simulation.',
    'Универсальные условия x1 не изменены: rating>=5.9 OR goals>=1 OR assists>=1 OR saves>=3 OR tacklesWon>=2.',
    'Между самостоятельными критериями одного уровня используется ИЛИ; внутри составного критерия — И.',
    'Применяется максимальный доказанный множитель; множители не суммируются.',
    'Сухой матч требует минимум 60 сыгранных минут и подтверждённой семантики статистики (goalsConceded известен).',
    'Отсутствующие показатели не подменяются нулями. Неопределённость не блокирует доказанный нижний уровень.',
    'Не применять критерии к футболисту, участие которого достоверно опровергнуто.',
  ],
  positions: { GK: gk, DEF: def, MID: mid, FWD: fwd },
};

export function getPerformanceRulesV3(version?: string): PerformanceRulesConfig {
  if (!version || version === B4_PERFORMANCE_RULES_V3.version) return B4_PERFORMANCE_RULES_V3;
  throw new Error(`Unknown performance rules version: ${version}`);
}
