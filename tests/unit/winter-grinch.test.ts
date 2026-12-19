import { describe, expect, it } from 'vitest';
import { advanceGrinchState, createGrinchState, viewGrinchState } from '@/lib/repo/trials/grinch';

describe('server-side Grinch rules', () => {
  it('creates stable, answerable tasks from distinct seeds', () => {
    const layouts = new Set<string>();
    for (let i = 0; i < 250; i++) {
      const seed = 'winter-fixture-' + i;
      const task = createGrinchState(seed);
      expect(task).toEqual(createGrinchState(seed));
      expect(task.board).toHaveLength(16);
      expect(task.board.filter(({ color }) => color === 'золотой')).toHaveLength(1);
      expect(task.questions).toHaveLength(3);
      for (const question of task.questions) {
        expect(question.options).toContain(question.answer);
        expect(new Set(question.options).size).toBe(4);
      }
      layouts.add(JSON.stringify(task.board));
    }
    expect(layouts.size).toBeGreaterThan(240);
  });

  it('requires three correct answers and ignores duplicate or out-of-phase actions', () => {
    const state = createGrinchState('phase-fixture');
    const correct = (index: number) => ({ type: 'answer' as const, index, value: state.questions[index]!.answer });
    expect(advanceGrinchState(state, 14_399, correct(0))).toBe(false);
    expect(viewGrinchState(state, 10_000, 10_000).phase).toBe('study');
    advanceGrinchState(state, 18_000);
    expect(viewGrinchState(state, 10_000, 28_000)).toMatchObject({ phase: 'recall' });
    expect(viewGrinchState(state, 10_000, 28_000)).not.toHaveProperty('question.answer');
    expect(advanceGrinchState(state, 19_000, correct(0))).toBe(true);
    expect(advanceGrinchState(state, 19_100, correct(0))).toBe(false);
    expect(advanceGrinchState(state, 20_000, correct(1))).toBe(true);
    expect(advanceGrinchState(state, 21_000, correct(2))).toBe(true);
    expect(state.result).toMatchObject({ won: true, score: '3/3' });
  });

  it('counts unattended questions as missed, including on reconnect', () => {
    const state = createGrinchState('timeout-fixture');
    advanceGrinchState(state, 54_900);
    expect(state.result).toMatchObject({ won: false, score: '0/3', at: 54_900 });
  });
});
