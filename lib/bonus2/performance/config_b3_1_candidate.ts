import type { Criterion, NormalizedPlayerMatchStats, PerformanceRulesConfig, PositionRuleSet } from './types';

function n(stats: NormalizedPlayerMatchStats, key: keyof NormalizedPlayerMatchStats): number | null {
  const v = stats[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
function ge(field: keyof NormalizedPlayerMatchStats, threshold: number) {
  return (stats: NormalizedPlayerMatchStats): boolean | null => {
    const v = n(stats, field);
    if (v === null) return null;
    return v >= threshold;
  };
}
function and(...tests: Array<(stats: NormalizedPlayerMatchStats) => boolean | null>) {
  return (stats: NormalizedPlayerMatchStats): boolean | null => {
    let hasUnknown = false;
    for (const t of tests) {
      const r = t(stats);
      if (r === false) return false;
      if (r === null) hasUnknown = true;
    }
    return hasUnknown ? null : true;
  };
}
function or(...tests: Array<(stats: NormalizedPlayerMatchStats) => boolean | null>) {
  return (stats: NormalizedPlayerMatchStats): boolean | null => {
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

// Universal x1 unchanged (owner-confirmed rule).
const universalX1: Criterion[] = [
  c('x1_rating_5_9', 'Rating >= 5.9', ['rating'], ge('rating', 5.9)),
  c('x1_goals_1', 'Goals >= 1', ['goals'], ge('goals', 1)),
  c('x1_assists_1', 'Assists >= 1', ['assists'], ge('assists', 1)),
  c('x1_saves_3', 'Saves >= 3', ['saves'], ge('saves', 3)),
  c('x1_tackles_won_2', 'Tackles won >= 2', ['tacklesWon'], ge('tacklesWon', 2)),
];

const gk: PositionRuleSet = {
  position: 'GK',
  x1: universalX1,
  x1_5: [
    c('GK2_x15_saves_6', 'Saves >= 6', ['saves'], ge('saves', 6)),
    c('GK2_x15_saves_4_rating_7_7', 'Saves >= 4 and rating >= 7.7', ['saves', 'rating'], and(ge('saves', 4), ge('rating', 7.7))),
    c('GK2_x15_pen_saved_1_saves_3', 'Penalty saved >= 1 and saves >= 3', ['penaltiesSaved', 'saves'], and(ge('penaltiesSaved', 1), ge('saves', 3))),
    c('GK2_x15_cleansheet60_saves_3_rating_7_4', 'Clean sheet 60+ min and saves >= 3 and rating >= 7.4', ['minutesPlayed', 'goalsConceded', 'saves', 'rating'], and(cleanSheet60, ge('saves', 3), ge('rating', 7.4))),
  ],
  x2: [
    c('GK2_x2_saves_8_rating_7_5', 'Saves >= 8 and rating >= 7.5', ['saves', 'rating'], and(ge('saves', 8), ge('rating', 7.5))),
    c('GK2_x2_pen_saved_1_saves_5', 'Penalty saved >= 1 and saves >= 5', ['penaltiesSaved', 'saves'], and(ge('penaltiesSaved', 1), ge('saves', 5))),
    c('GK2_x2_cleansheet60_saves_6_rating_7_8', 'Clean sheet 60+ min and saves >= 6 and rating >= 7.8', ['minutesPlayed', 'goalsConceded', 'saves', 'rating'], and(cleanSheet60, ge('saves', 6), ge('rating', 7.8))),
  ],
};

const def: PositionRuleSet = {
  position: 'DEF',
  x1: universalX1,
  x1_5: [
    c('DEF_x15_tackles_3_interceptions_2', 'Tackles won >= 3 and interceptions >= 2', ['tacklesWon', 'interceptions'], and(ge('tacklesWon', 3), ge('interceptions', 2))),
    c('DEF_x15_clearances_6_rating_7_0', 'Clearances >= 6 and rating >= 7.0', ['clearances', 'rating'], and(ge('clearances', 6), ge('rating', 7.0))),
    c('DEF_x15_goal_or_assist_rating_7_0', '(Goal >= 1 or assist >= 1) and rating >= 7.0', ['goals', 'assists', 'rating'], and(or(ge('goals', 1), ge('assists', 1)), ge('rating', 7.0))),
    c('DEF_x15_cleansheet60_tackles_plus_interceptions_4', 'Clean sheet 60+ min and (tackles won + interceptions) >= 4', ['minutesPlayed', 'goalsConceded', 'tacklesWon', 'interceptions'], and(cleanSheet60, (stats) => {
      const t = n(stats, 'tacklesWon'); const i = n(stats, 'interceptions');
      if (t === null || i === null) return null; return (t + i) >= 4;
    })),
    c('DEF_x15_keypasses_2_rating_7_0', 'Key passes >= 2 and rating >= 7.0', ['keyPasses', 'rating'], and(ge('keyPasses', 2), ge('rating', 7.0))),
  ],
  x2: [
    c('DEF_x2_goal_cleansheet60', 'Goal >= 1 and clean sheet 60+ min', ['goals', 'minutesPlayed', 'goalsConceded'], and(ge('goals', 1), cleanSheet60)),
    c('DEF_x2_tackles_4_interceptions_2_rating_7_5', 'Tackles won >= 4 and interceptions >= 2 and rating >= 7.5', ['tacklesWon', 'interceptions', 'rating'], and(ge('tacklesWon', 4), ge('interceptions', 2), ge('rating', 7.5))),
    c('DEF_x2_rating_8_0_cleansheet60', 'Rating >= 8.0 and clean sheet 60+ min', ['rating', 'minutesPlayed', 'goalsConceded'], and(ge('rating', 8.0), cleanSheet60)),
  ],
};

const mid: PositionRuleSet = {
  position: 'MID',
  x1: universalX1,
  x1_5: [
    c('MID_x15_goal_or_assist_rating_7_2', '(Goal >= 1 or assist >= 1) and rating >= 7.2', ['goals', 'assists', 'rating'], and(or(ge('goals', 1), ge('assists', 1)), ge('rating', 7.2))),
    c('MID_x15_keypasses_2_tackles_plus_interceptions_3', 'Key passes >= 2 and (tackles won + interceptions) >= 3', ['keyPasses', 'tacklesWon', 'interceptions'], and(ge('keyPasses', 2), (stats) => {
      const t = n(stats, 'tacklesWon'); const i = n(stats, 'interceptions');
      if (t === null || i === null) return null; return (t + i) >= 3;
    })),
    c('MID_x15_dribbles_2_keypass_1_rating_7_0', 'Dribbles won >= 2 and key pass >= 1 and rating >= 7.0', ['dribblesWon', 'keyPasses', 'rating'], and(ge('dribblesWon', 2), ge('keyPasses', 1), ge('rating', 7.0))),
    c('MID_x15_tackles_4_rating_7_0', 'Tackles won >= 4 and rating >= 7.0', ['tacklesWon', 'rating'], and(ge('tacklesWon', 4), ge('rating', 7.0))),
  ],
  x2: [
    c('MID2_x2_goals_plus_assists_2_rating_7_8', '(Goals + assists) >= 2 and rating >= 7.8', ['goals', 'assists', 'rating'], and((stats) => {
      const g = n(stats, 'goals'); const a = n(stats, 'assists');
      if (g === null || a === null) return null; return (g + a) >= 2;
    }, ge('rating', 7.8))),
    c('MID_x2_keypasses_3_goal_contribution_1', 'Key passes >= 3 and (goal >= 1 or assist >= 1)', ['keyPasses', 'goals', 'assists'], and(ge('keyPasses', 3), or(ge('goals', 1), ge('assists', 1)))),
    c('MID2_x2_rating_8_3', 'Rating >= 8.3', ['rating'], ge('rating', 8.3)),
  ],
};

const fwd: PositionRuleSet = {
  position: 'FWD',
  x1: universalX1,
  x1_5: [
    c('FWD2_x15_goals_1_rating_7_0', 'Goal >= 1 and rating >= 7.0', ['goals', 'rating'], and(ge('goals', 1), ge('rating', 7.0))),
    c('FWD2_x15_shots_on_target_2_rating_7_0', 'Shots on target >= 2 and rating >= 7.0', ['shotsOnTarget', 'rating'], and(ge('shotsOnTarget', 2), ge('rating', 7.0))),
    c('FWD2_x15_assists_1_shot_or_keypass', 'Assist >= 1 and (shots on target >= 1 or key pass >= 1)', ['assists', 'shotsOnTarget', 'keyPasses'], and(ge('assists', 1), or(ge('shotsOnTarget', 1), ge('keyPasses', 1)))),
    c('FWD2_x15_assists_1_rating_7_0', 'Assist >= 1 and rating >= 7.0', ['assists', 'rating'], and(ge('assists', 1), ge('rating', 7.0))),
    c('FWD_x15_dribbles_3_rating_7_0', 'Dribbles won >= 3 and rating >= 7.0', ['dribblesWon', 'rating'], and(ge('dribblesWon', 3), ge('rating', 7.0))),
    c('FWD2_x15_goal_contribution_1_sot_2_rating_6_8', 'Goal contribution >= 1 and shots on target >= 2 and rating >= 6.8', ['goals', 'assists', 'shotsOnTarget', 'rating'], and(or(ge('goals', 1), ge('assists', 1)), ge('shotsOnTarget', 2), ge('rating', 6.8))),
    c('FWD2_x15_keypasses_2_rating_7_0', 'Key passes >= 2 and rating >= 7.0', ['keyPasses', 'rating'], and(ge('keyPasses', 2), ge('rating', 7.0))),
  ],
  x2: [
    c('FWD_x2_goals_2', 'Goals >= 2', ['goals'], ge('goals', 2)),
    c('FWD2_x2_goal_1_assist_1_rating_7_3', 'Goal >= 1 and assist >= 1 and rating >= 7.3', ['goals', 'assists', 'rating'], and(ge('goals', 1), ge('assists', 1), ge('rating', 7.3))),
    c('FWD_x2_shots_on_target_4_rating_7_8', 'Shots on target >= 4 and rating >= 7.8', ['shotsOnTarget', 'rating'], and(ge('shotsOnTarget', 4), ge('rating', 7.8))),
  ],
};

export const B3_1_CANDIDATE_RULES_V2: PerformanceRulesConfig = {
  version: 'b3_1_candidate_v2',
  label: 'B3.1 calibration candidate (dry-run only, NOT approved)',
  status: 'dry_run',
  notes: [
    'Candidate only. Not owner-approved for production.',
    'Universal x1 unchanged from B2.2.',
    'GK x1.5/x2 tightened to reduce over-frequency.',
    'FWD x1.5 loosened with football-obvious attacking criteria.',
    'MID x2 slightly tightened.',
    'Must be validated on extended representative sample before approval.',
  ],
  positions: { GK: gk, DEF: def, MID: mid, FWD: fwd },
};
