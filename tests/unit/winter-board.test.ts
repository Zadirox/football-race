import { describe, expect, it } from 'vitest';
import geometry from '@/public/art/map/environment/chapter-02/chapter-02-geometry-v2.json';
import { FIRST_CELL, LAST_CELL, makePlayer } from '@/lib/game/engine';
import { LARGE_SEASON_ROUTE, LEGACY_ROUTE, planSeasonAdvance, planSeasonRollback } from '@/lib/game/season-route';
import { winterBoard, winterBoardCellsForDisplay } from '@/lib/repo/winter-board';

describe('versioned routes', () => {
  it('keeps the existing engine on the original finish at cell 80', () => {
    expect([FIRST_CELL, LAST_CELL]).toEqual([LEGACY_ROUTE.firstCell, LEGACY_ROUTE.lastCell]);
    expect(makePlayer(79).finished).toBe(false);
    expect(makePlayer(80).finished).toBe(true);
  });

  it('reserves the five chapter ranges and leaves chapters III–V unavailable', () => {
    expect(LARGE_SEASON_ROUTE.chapters.map(({ firstCell, lastCell, contentAvailable }) =>
      [firstCell, lastCell, contentAvailable],
    )).toEqual([
      [1, 80, true],
      [81, 160, true],
      [161, 240, false],
      [241, 320, false],
      [321, 400, false],
    ]);
  });
});

describe('Winter Capital board', () => {
  it('matches the accepted geometry, district boundaries and cell counts', () => {
    const { districts, cells } = winterBoard;
    expect(winterBoard.mode).toBe('inactive');
    expect(cells.map(({ idx }) => idx)).toEqual(Array.from({ length: 80 }, (_, i) => 81 + i));
    expect(geometry.points.map(({ idx }) => idx)).toEqual(cells.map(({ idx }) => idx));
    expect(districts).toHaveLength(5);
    for (const { id, first, last } of districts) {
      expect(geometry.points.filter(({ district }) => district === id).map(({ idx }) => idx))
        .toEqual(Array.from({ length: last - first + 1 }, (_, i) => first + i));
    }
    expect(cells[0]?.kind).toBe('start');
    expect(cells.at(-1)?.kind).toBe('finish');
    expect(cells.filter(({ kind }) => kind === 'plain')).toHaveLength(28);
    expect(cells.filter(({ kind }) => kind === 'event')).toHaveLength(50);
    expect(cells.filter(({ secret }) => secret)).toHaveLength(8);
    expect(new Set(cells.flatMap(({ mechanicCode }) =>
      mechanicCode && Number(mechanicCode) >= 38 ? [mechanicCode] : [],
    )).size).toBe(17);
  });

  it('masks hidden mechanic assignments until their cell is revealed', () => {
    const hidden = winterBoard.cells.find(({ secret }) => secret)!;
    const before = winterBoardCellsForDisplay(new Set());
    const after = winterBoardCellsForDisplay(new Set([hidden.idx]));
    expect(before.filter(({ mechanicCode }) => mechanicCode === 'secret')).toHaveLength(8);
    expect(before.find(({ idx }) => idx === hidden.idx)).toEqual({
      idx: hidden.idx,
      kind: 'event',
      mechanicCode: 'secret',
    });
    expect(after.filter(({ mechanicCode }) => mechanicCode === 'secret')).toHaveLength(7);
    expect(after.find(({ idx }) => idx === hidden.idx)?.mechanicCode).toBe(hidden.mechanicCode);
  });
});

describe('large season movement', () => {
  it('crosses from 79 through 80 to 81 and preserves overflow into chapter II', () => {
    expect(planSeasonAdvance(79, 1)).toMatchObject({ position: 80, enteredChapters: [], finished: false });
    expect(planSeasonAdvance(80, 1)).toMatchObject({ position: 81, enteredChapters: [2], finished: false });
    expect(planSeasonAdvance(79, 4)).toMatchObject({ position: 83, enteredChapters: [2], unusedSteps: 0 });
  });

  it('holds a player at 160 and keeps remaining steps until chapter III is available', () => {
    expect(planSeasonAdvance(159, 1)).toMatchObject({
      position: 160, unusedSteps: 0, waitingForChapter: 3, finished: false,
    });
    const waiting = planSeasonAdvance(159, 5);
    expect(waiting).toEqual({
      position: 160, unusedSteps: 4, waitingForChapter: 3, enteredChapters: [], finished: false,
    });
    const openRoute = LARGE_SEASON_ROUTE.chapters.map((chapter) => ({
      ...chapter,
      contentAvailable: chapter.chapter <= 3,
    }));
    expect(planSeasonAdvance(waiting.position, waiting.unusedSteps, openRoute)).toEqual({
      position: 164, unusedSteps: 0, waitingForChapter: null, enteredChapters: [3], finished: false,
    });
  });

  it('never rolls a player back into a previous chapter', () => {
    expect(planSeasonRollback(85, 6)).toBe(81);
    expect(planSeasonRollback(5, 6)).toBe(1);
  });

  it('marks a finish only at the end of the fully open large season', () => {
    const openRoute = LARGE_SEASON_ROUTE.chapters.map((chapter) => ({
      ...chapter,
      contentAvailable: true,
    }));
    expect(planSeasonAdvance(398, 6, openRoute)).toMatchObject({
      position: 400, unusedSteps: 0, waitingForChapter: null, finished: true,
    });
  });
});
