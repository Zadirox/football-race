import type { PlayerProfileId } from './models';

// Documented assumptions per profile (used in simulation)
export interface ProfileAssumptions {
  id: PlayerProfileId;
  labelRu: string;
  // activity
  activeDaysPerWeek: number; // average
  // predictions per active day (approx)
  questionsPerActiveDay: number;
  correctRate: number; // fraction of questions answered correctly
  exactScoreHitProbPerQuestion: number; // rough prob to get an exact score hit in a question context (simplified)
  // collection pace per 30 days (new items)
  newUniquesPer30d: number;
  newEpicsPer30d: number;
  newLegendariesPer30d: number;
  fullTeamsPerSeason: number; // how many first full teams in a big season (approx)
  // lineup bonuses per 30 days (activated bonuses count)
  lineupBonusesPer30d: number;
  allMembersBonusDaysPerMonth: number; // times in a month all members gave bonus (counts toward "all lineup members gave bonus → II, max once/month")
  // route progression speed (approx cells per active day, rough) — used to estimate promotions in time windows
  cellsPerActiveDay: number;
}

export const PROFILES: Record<PlayerProfileId, ProfileAssumptions> = {
  low_activity: {
    id: 'low_activity',
    labelRu: 'Малоактивный',
    activeDaysPerWeek: 2,
    questionsPerActiveDay: 5,
    correctRate: 0.45,
    exactScoreHitProbPerQuestion: 0.08,
    newUniquesPer30d: 3,
    newEpicsPer30d: 0.2,
    newLegendariesPer30d: 0.05,
    fullTeamsPerSeason: 0,
    lineupBonusesPer30d: 2,
    allMembersBonusDaysPerMonth: 0,
    cellsPerActiveDay: 0.8,
  },
  normal: {
    id: 'normal',
    labelRu: 'Обычный',
    activeDaysPerWeek: 4,
    questionsPerActiveDay: 8,
    correctRate: 0.55,
    exactScoreHitProbPerQuestion: 0.12,
    newUniquesPer30d: 10,
    newEpicsPer30d: 1,
    newLegendariesPer30d: 0.2,
    fullTeamsPerSeason: 1,
    lineupBonusesPer30d: 6,
    allMembersBonusDaysPerMonth: 0.3,
    cellsPerActiveDay: 1.5,
  },
  active: {
    id: 'active',
    labelRu: 'Активный',
    activeDaysPerWeek: 6,
    questionsPerActiveDay: 10,
    correctRate: 0.6,
    exactScoreHitProbPerQuestion: 0.15,
    newUniquesPer30d: 20,
    newEpicsPer30d: 2,
    newLegendariesPer30d: 0.5,
    fullTeamsPerSeason: 2,
    lineupBonusesPer30d: 12,
    allMembersBonusDaysPerMonth: 1,
    cellsPerActiveDay: 2.5,
  },
  very_successful: {
    id: 'very_successful',
    labelRu: 'Очень успешный',
    activeDaysPerWeek: 7,
    questionsPerActiveDay: 12,
    correctRate: 0.7,
    exactScoreHitProbPerQuestion: 0.2,
    newUniquesPer30d: 35,
    newEpicsPer30d: 4,
    newLegendariesPer30d: 1,
    fullTeamsPerSeason: 4,
    lineupBonusesPer30d: 20,
    allMembersBonusDaysPerMonth: 2,
    cellsPerActiveDay: 4,
  },
  speed_runner: {
    id: 'speed_runner',
    labelRu: 'Максимизирующий скорость движения',
    activeDaysPerWeek: 7,
    questionsPerActiveDay: 10,
    correctRate: 0.6,
    exactScoreHitProbPerQuestion: 0.15,
    newUniquesPer30d: 15,
    newEpicsPer30d: 1.5,
    newLegendariesPer30d: 0.3,
    fullTeamsPerSeason: 1,
    lineupBonusesPer30d: 8,
    allMembersBonusDaysPerMonth: 0.5,
    cellsPerActiveDay: 6, // moves fast
  },
  collector: {
    id: 'collector',
    labelRu: 'Коллекционер',
    activeDaysPerWeek: 5,
    questionsPerActiveDay: 8,
    correctRate: 0.55,
    exactScoreHitProbPerQuestion: 0.12,
    newUniquesPer30d: 50,
    newEpicsPer30d: 6,
    newLegendariesPer30d: 2,
    fullTeamsPerSeason: 6,
    lineupBonusesPer30d: 5,
    allMembersBonusDaysPerMonth: 0.2,
    cellsPerActiveDay: 1.2,
  },
  case_focused: {
    id: 'case_focused',
    labelRu: 'Игрок, выбирающий исключительно чемоданы',
    activeDaysPerWeek: 5,
    questionsPerActiveDay: 9,
    correctRate: 0.58,
    exactScoreHitProbPerQuestion: 0.14,
    newUniquesPer30d: 12,
    newEpicsPer30d: 1.5,
    newLegendariesPer30d: 0.4,
    fullTeamsPerSeason: 2,
    lineupBonusesPer30d: 8,
    allMembersBonusDaysPerMonth: 0.8,
    cellsPerActiveDay: 2,
  },
  draft_focused: {
    id: 'draft_focused',
    labelRu: 'Игрок, выбирающий исключительно драфты',
    activeDaysPerWeek: 5,
    questionsPerActiveDay: 9,
    correctRate: 0.58,
    exactScoreHitProbPerQuestion: 0.14,
    newUniquesPer30d: 12,
    newEpicsPer30d: 1.5,
    newLegendariesPer30d: 0.4,
    fullTeamsPerSeason: 2,
    lineupBonusesPer30d: 8,
    allMembersBonusDaysPerMonth: 0.8,
    cellsPerActiveDay: 2,
  },
};
