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

function eq(field: keyof NormalizedPlayerMatchStats, threshold: number): (stats: NormalizedPlayerMatchStats) => boolean | null {
  return (stats) => {
    const v = n(stats, field);
    if (v === null) return null;
    return v === threshold;
  };
}

function and(...tests: Array<(stats: NormalizedPlayerMatchStats) => boolean | null>): (stats: NormalizedPlayerMatchStats) => boolean | null {
  return (stats) => {
    let hasUnknown = false;
    for (const t of tests) {
      const r = t(stats);
      if (r === false) return false; // definite fail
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
  if (min === null || gc === null) return null;
  return min >= 60 && gc === 0;
}

function c(id: string, label: string, fields: string[], test: (stats: NormalizedPlayerMatchStats) => boolean | null): Criterion {
  return { id, label, fields, test };
}

// Universal x1 (B2.2 confirmed): rating>=5.9 OR goals>=1 OR assists>=1 OR saves>=3 OR tacklesWon>=2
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
    c('GK_x15_saves_5', 'Сейвы >= 5', ['saves'], ge('saves', 5)),
    c('GK_x15_saves_3_rating_7_5', 'Сейвы >= 3 и рейтинг >= 7.5', ['saves', 'rating'], and(ge('saves', 3), ge('rating', 7.5))),
    c('GK_x15_pen_saved_1', 'Отражённый пенальти >= 1', ['penaltiesSaved'], ge('penaltiesSaved', 1)),
    c('GK_x15_cleansheet60_rating_7_0', 'Сухой матч 60+ мин и рейтинг >= 7.0', ['minutesPlayed', 'goalsConceded', 'rating'], and(cleanSheet60, ge('rating', 7.0))),
  ],
  x2: [
    c('GK_x2_saves_7_rating_7_5', 'Сейвы >= 7 и рейтинг >= 7.5', ['saves', 'rating'], and(ge('saves', 7), ge('rating', 7.5))),
    c('GK_x2_pen_saved_1_saves_4', 'Отражённый пенальти >= 1 и сейвы >= 4', ['penaltiesSaved', 'saves'], and(ge('penaltiesSaved', 1), ge('saves', 4))),
    c('GK_x2_cleansheet60_saves_5_rating_7_8', 'Сухой матч 60+ мин и сейвы >= 5 и рейтинг >= 7.8', ['minutesPlayed', 'goalsConceded', 'saves', 'rating'], and(cleanSheet60, ge('saves', 5), ge('rating', 7.8))),
  ],
};

const def: PositionRuleSet = {
  position: 'DEF',
  x1: universalX1,
  x1_5: [
    c('DEF_x15_tackles_3_interceptions_2', 'Успешные отборы >= 3 и перехваты >= 2', ['tacklesWon', 'interceptions'], and(ge('tacklesWon', 3), ge('interceptions', 2))),
    c('DEF_x15_clearances_6_rating_7_0', 'Выносы >= 6 и рейтинг >= 7.0', ['clearances', 'rating'], and(ge('clearances', 6), ge('rating', 7.0))),
    c('DEF_x15_goal_or_assist_rating_7_0', '(Гол >= 1 или передача >= 1) и рейтинг >= 7.0', ['goals', 'assists', 'rating'], and(or(ge('goals', 1), ge('assists', 1)), ge('rating', 7.0))),
    c('DEF_x15_cleansheet60_tackles_plus_interceptions_4', 'Сухой матч 60+ мин и (отборы + перехваты) >= 4', ['minutesPlayed', 'goalsConceded', 'tacklesWon', 'interceptions'], and(cleanSheet60, (stats) => {
      const t = n(stats, 'tacklesWon'); const i = n(stats, 'interceptions');
      if (t === null || i === null) return null; return (t + i) >= 4;
    })),
    c('DEF_x15_keypasses_2_rating_7_0', 'Ключевые пасы >= 2 и рейтинг >= 7.0', ['keyPasses', 'rating'], and(ge('keyPasses', 2), ge('rating', 7.0))),
  ],
  x2: [
    c('DEF_x2_goal_cleansheet60', 'Гол >= 1 и сухой матч 60+ мин', ['goals', 'minutesPlayed', 'goalsConceded'], and(ge('goals', 1), cleanSheet60)),
    c('DEF_x2_tackles_4_interceptions_2_rating_7_5', 'Отборы >= 4 и перехваты >= 2 и рейтинг >= 7.5', ['tacklesWon', 'interceptions', 'rating'], and(ge('tacklesWon', 4), ge('interceptions', 2), ge('rating', 7.5))),
    c('DEF_x2_rating_8_0_cleansheet60', 'Рейтинг >= 8.0 и сухой матч 60+ мин', ['rating', 'minutesPlayed', 'goalsConceded'], and(ge('rating', 8.0), cleanSheet60)),
  ],
};

const mid: PositionRuleSet = {
  position: 'MID',
  x1: universalX1,
  x1_5: [
    c('MID_x15_goal_or_assist_rating_7_2', '(Гол >= 1 или передача >= 1) и рейтинг >= 7.2', ['goals', 'assists', 'rating'], and(or(ge('goals', 1), ge('assists', 1)), ge('rating', 7.2))),
    c('MID_x15_keypasses_2_tackles_plus_interceptions_3', 'Ключевые пасы >= 2 и (отборы + перехваты) >= 3', ['keyPasses', 'tacklesWon', 'interceptions'], and(ge('keyPasses', 2), (stats) => {
      const t = n(stats, 'tacklesWon'); const i = n(stats, 'interceptions');
      if (t === null || i === null) return null; return (t + i) >= 3;
    })),
    c('MID_x15_dribbles_2_keypass_1_rating_7_0', 'Успешные обводки >= 2 и ключевой пас >= 1 и рейтинг >= 7.0', ['dribblesWon', 'keyPasses', 'rating'], and(ge('dribblesWon', 2), ge('keyPasses', 1), ge('rating', 7.0))),
    c('MID_x15_tackles_4_rating_7_0', 'Успешные отборы >= 4 и рейтинг >= 7.0', ['tacklesWon', 'rating'], and(ge('tacklesWon', 4), ge('rating', 7.0))),
  ],
  x2: [
    c('MID_x2_goals_plus_assists_2_rating_7_5', '(Голы + передачи) >= 2 и рейтинг >= 7.5', ['goals', 'assists', 'rating'], and((stats) => {
      const g = n(stats, 'goals'); const a = n(stats, 'assists');
      if (g === null || a === null) return null; return (g + a) >= 2;
    }, ge('rating', 7.5))),
    c('MID_x2_keypasses_3_goal_contribution_1', 'Ключевые пасы >= 3 и (гол >= 1 или передача >= 1)', ['keyPasses', 'goals', 'assists'], and(ge('keyPasses', 3), or(ge('goals', 1), ge('assists', 1)))),
    c('MID_x2_rating_8_2', 'Рейтинг >= 8.2', ['rating'], ge('rating', 8.2)),
  ],
};

const fwd: PositionRuleSet = {
  position: 'FWD',
  x1: universalX1,
  x1_5: [
    c('FWD_x15_goals_1_rating_7_2', 'Гол >= 1 и рейтинг >= 7.2', ['goals', 'rating'], and(ge('goals', 1), ge('rating', 7.2))),
    c('FWD_x15_shots_on_target_3_rating_7_0', 'Удары в створ >= 3 и рейтинг >= 7.0', ['shotsOnTarget', 'rating'], and(ge('shotsOnTarget', 3), ge('rating', 7.0))),
    c('FWD_x15_assists_1_shots_on_target_2', 'Передача >= 1 и удары в створ >= 2', ['assists', 'shotsOnTarget'], and(ge('assists', 1), ge('shotsOnTarget', 2))),
    c('FWD_x15_dribbles_3_rating_7_0', 'Успешные обводки >= 3 и рейтинг >= 7.0', ['dribblesWon', 'rating'], and(ge('dribblesWon', 3), ge('rating', 7.0))),
  ],
  x2: [
    c('FWD_x2_goals_2', 'Голы >= 2', ['goals'], ge('goals', 2)),
    c('FWD_x2_goal_1_assist_1_rating_7_5', 'Гол >= 1 и передача >= 1 и рейтинг >= 7.5', ['goals', 'assists', 'rating'], and(ge('goals', 1), ge('assists', 1), ge('rating', 7.5))),
    c('FWD_x2_shots_on_target_4_rating_7_8', 'Удары в створ >= 4 и рейтинг >= 7.8', ['shotsOnTarget', 'rating'], and(ge('shotsOnTarget', 4), ge('rating', 7.8))),
  ],
};

export const B2_CALIBRATED_RULES_V1: PerformanceRulesConfig = {
  version: 'b2_calibrated_v1',
  label: 'B2.2 calibrated recommendation (dry-run default)',
  status: 'dry_run',
  notes: [
    'Калиброванные пороги B2.2; не утверждены владельцем как финальные production-правила.',
    'Универсальный x1 по подтверждённой спецификации: rating>=5.9 OR goals>=1 OR assists>=1 OR saves>=3 OR tacklesWon>=2.',
    'Missing поля не считаются нулём; неизвестность блокирует только недоказанный уровень.',
    'GK x2 по выборке 20 матчей остаётся выше цели 3-7%; требуется повторная калибровка на расширенной выборке.',
  ],
  positions: { GK: gk, DEF: def, MID: mid, FWD: fwd },
};

import { B3_1_CANDIDATE_RULES_V2 } from './config_b3_1_candidate';
import { B4_PERFORMANCE_RULES_V3 } from './config_v3';

export function getRulesConfig(version?: string): PerformanceRulesConfig {
  if (!version || version === B2_CALIBRATED_RULES_V1.version) return B2_CALIBRATED_RULES_V1;
  if (version === B3_1_CANDIDATE_RULES_V2.version) return B3_1_CANDIDATE_RULES_V2;
  if (version === B4_PERFORMANCE_RULES_V3.version) return B4_PERFORMANCE_RULES_V3;
  throw new Error(`Unknown performance rules version: ${version}`);
}
