import { describe, expect, it } from 'vitest';
import { planSeasonAdvance, WINTER_CHAPTER } from '@/lib/game/season-route';

describe('season route chapter access (owner acceptance)', () => {
  it('positions 79 and 80 remain in chapter 1 and do not enter chapter 2', () => {
    expect(planSeasonAdvance(79, 0).position).toBe(79);
    expect(planSeasonAdvance(79, 0).enteredChapters).toEqual([]);
    expect(planSeasonAdvance(80, 0).position).toBe(80);
    expect(planSeasonAdvance(80, 0).enteredChapters).toEqual([]);
  });

  it('crossing from 80 to 81 enters chapter 2 authoritatively', () => {
    const move = planSeasonAdvance(80, 1);
    expect(move.position).toBe(81);
    expect(move.enteredChapters).toEqual([WINTER_CHAPTER.chapter]);
    expect(move.waitingForChapter).toBeNull();
  });

  it('player already at 81 is in chapter 2 and does not re-enter chapter 2', () => {
    const move = planSeasonAdvance(81, 0);
    expect(move.position).toBe(81);
    expect(move.enteredChapters).toEqual([]);
  });
});
