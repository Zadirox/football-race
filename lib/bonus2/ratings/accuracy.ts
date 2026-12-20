export type AccuracyRatingRulesVersion = 'b4_accuracy_rating_v1';
export const ACCURACY_RATING_RULES_VERSION: AccuracyRatingRulesVersion = 'b4_accuracy_rating_v1';
export const ACCURACY_MIN_ANSWERS = 50;
export const ACCURACY_PRIOR_WEIGHT = 100;

export type AccuracyInput = {
  profileId: string;
  answered: number; // valid completed predictions
  correct: number;
};

export type AccuracyRatingRow = {
  profileId: string;
  answered: number;
  correct: number;
  rawAccuracy: number | null; // 0..1
  adjustedAccuracy: number | null; // 0..1
  leagueAvgAccuracy: number; // 0..1
  calibration: boolean;
  status: 'calibration' | 'rated';
  minAnswers: number;
};

export function computeLeagueAverageAccuracy(rows: AccuracyInput[]): number {
  let totalAnswered = 0;
  let totalCorrect = 0;
  for (const r of rows) {
    const answered = Math.max(0, Math.trunc(r.answered));
    const correct = Math.min(answered, Math.max(0, Math.trunc(r.correct)));
    totalAnswered += answered;
    totalCorrect += correct;
  }
  if (totalAnswered <= 0) return 0;
  return totalCorrect / totalAnswered;
}

export function computeAdjustedAccuracy(correct: number, answered: number, leagueAvgAccuracy: number): number | null {
  if (!Number.isFinite(correct) || !Number.isFinite(answered) || !Number.isFinite(leagueAvgAccuracy)) return null;
  if (answered < 0 || correct < 0 || correct > answered) return null;
  if (answered === 0 && leagueAvgAccuracy === 0) return 0;
  // adjustedAccuracy = (correct + leagueAvgAccuracy × 100) / (answers + 100)
  return (correct + leagueAvgAccuracy * ACCURACY_PRIOR_WEIGHT) / (answered + ACCURACY_PRIOR_WEIGHT);
}

export function buildAccuracyRatingRows(rows: AccuracyInput[], minAnswers = ACCURACY_MIN_ANSWERS): AccuracyRatingRow[] {
  const leagueAvgAccuracy = computeLeagueAverageAccuracy(rows);
  return rows.map((r) => {
    const answered = Math.max(0, Math.trunc(r.answered));
    const correct = Math.min(answered, Math.max(0, Math.trunc(r.correct)));
    const rawAccuracy = answered > 0 ? correct / answered : null;
    const adjustedAccuracy = computeAdjustedAccuracy(correct, answered, leagueAvgAccuracy);
    const calibration = answered < minAnswers;
    return {
      profileId: r.profileId,
      answered,
      correct,
      rawAccuracy,
      adjustedAccuracy,
      leagueAvgAccuracy,
      calibration,
      status: calibration ? 'calibration' : 'rated',
      minAnswers,
    };
  });
}

export function sortAccuracyRatingRows<T extends AccuracyRatingRow>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    // calibrated rows go after rated? The spec says "До достижения порога — статус Калибровка" and sorting order given.
    // Sort by adjusted accuracy desc, then answers desc, then correct desc.
    const aa = a.adjustedAccuracy ?? -1;
    const ab = b.adjustedAccuracy ?? -1;
    if (ab !== aa) return ab - aa;
    if (b.answered !== a.answered) return b.answered - a.answered;
    if (b.correct !== a.correct) return b.correct - a.correct;
    return a.profileId.localeCompare(b.profileId);
  });
}

export function formatPercent01(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  return `${(value * 100).toFixed(1).replace(/\.0$/, '')}%`;
}
