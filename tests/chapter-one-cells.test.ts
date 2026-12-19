import { describe, expect, it } from 'vitest';
import { chapterOneCells, hasCompleteChapterOne } from '@/lib/game/chapter-one-cells';
import { cellPoint } from '@/lib/game/map-layout';
import { winterBoard, winterBoardCellsForDisplay } from '@/lib/repo/winter-board';
import { winterCellPoint } from '@/lib/game/winter-map-layout';
import type { CellView } from '@/lib/types';

const plain = (idx: number): CellView => ({ idx, kind: 'plain', mechanicCode: null });
const full = Array.from({ length: 80 }, (_, i) => plain(i + 1));

describe('результат загрузки игровых клеток', () => {
  it('не принимает кэш, в котором потерялись клетки первой главы', () => {
    for (const payload of [undefined, [], [plain(81)], [...full.slice(1), plain(80)], [...full.slice(1), { ...plain(1), kind: '' }]]) {
      expect(hasCompleteChapterOne(payload)).toBe(false);
    }
    expect(hasCompleteChapterOne(full)).toBe(true);
  });

  it('разделяет две главы и не подменяет недостающие данные придуманными клетками', () => {
    const event: CellView = { idx: 2, kind: 'event', mechanicCode: '01' };
    expect(chapterOneCells([plain(81), event, plain(80), plain(0)])).toEqual([event, plain(80)]);
    expect(chapterOneCells([...full, plain(81), plain(160)])).toEqual(full);
  });

  it('на обеих картах 80 уникальных видимых координат; секреты не раскрыты', () => {
    const points = full.map(({ idx }) => cellPoint(idx));
    const winter = winterBoardCellsForDisplay(new Set());
    const winterPoints = winter.map(({ idx }) => winterCellPoint(idx));
    for (const group of [points, winterPoints]) {
      expect(group.every((p) => p && p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)).toBe(true);
      expect(new Set(group.map((p) => p && `${p.x},${p.y}`)).size).toBe(80);
    }
    expect(winter.filter((entry) => entry.mechanicCode === 'secret').map((entry) => entry.idx)).toEqual(
      winterBoard.cells.filter((entry) => entry.secret).map((entry) => entry.idx),
    );
  });
});
