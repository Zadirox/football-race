import { describe, expect, it } from 'vitest';
import { advanceFootballState, createFootballState, viewFootballState } from '@/lib/repo/trials/football';

type Summary = {
  football: { correct: number; total: number; answered: number; required: number; timedOut: boolean };
  stats: { label: string; value: string }[];
  rows: { title: string; status: string; player?: unknown; correct?: unknown; options?: unknown }[];
};

function fanWithSkipped(skip: number[]) {
  const state = createFootballState('fan', 'rendered-regression-4-5');
  for (let i = 0; i < state.questions.length; i++) {
    const show = state.deadline;
    advanceFootballState('fan', state, show);
    if (skip.includes(i)) advanceFootballState('fan', state, state.deadline);
    else {
      const correct = state.questions[i]!.correct;
      if (typeof correct !== 'string') throw Error('Fixture should be single-choice.');
      advanceFootballState('fan', state, show + 500, { type: 'pick', id: correct, round: i });
    }
    if (i < state.questions.length - 1) expect(state.result).toBeNull();
    advanceFootballState('fan', state, state.deadline);
  }
  const view = viewFootballState('fan', state, 10_000, 10_000 + state.deadline);
  if (!('review' in view) || !view.review || !view.result) throw Error('Missing terminal DTO.');
  return { review: view.review as Summary, result: view.result };
}

describe('Футбольный гений: одинаковый итог по раундам и честный разбор', () => {
  it('displays 4/5 at 80% with four answers and safely identifies an unanswered fifth round', () => {
    const { review, result } = fanWithSkipped([4]);
    expect(result).toMatchObject({ won: true, score: '4 / 5', timedOut: false });
    expect(review.football).toEqual({ correct: 4, total: 5, answered: 4, required: 4, timedOut: false });
    expect(review.stats.map(stat => stat.value)).toEqual(['4 из 5', '4 из 5', '80%']);
    expect(review.rows.map(row => row.status)).toEqual(['ok', 'ok', 'ok', 'ok', 'missed']);
    expect(review.rows[4]).toMatchObject({ correct: expect.anything(), options: expect.any(Array), player: 'Не выбрано' });
  });

  it('preserves the position of unanswered rounds and the four correct threshold', () => {
    const { review, result } = fanWithSkipped([1, 3]);
    expect(result).toMatchObject({ won: false, score: '3 / 5', timedOut: false });
    expect(review.football).toEqual({ correct: 3, total: 5, answered: 3, required: 4, timedOut: false });
    expect(review.rows.map(row => row.status)).toEqual(['ok', 'missed', 'ok', 'missed', 'ok']);
  });

  it('reports a timeout and reviews all shown questions with no answers', () => {
    const { review, result } = fanWithSkipped([0, 1, 2, 3, 4]);
    expect(result).toMatchObject({ won: false, score: '0 / 5', timedOut: true });
    expect(review.football).toEqual({ correct: 0, total: 5, answered: 0, required: 4, timedOut: true });
    expect(review.rows.every(row => row.status === 'missed' && row.correct && Array.isArray(row.options) && row.player === 'Не выбрано')).toBe(true);
  });
});
