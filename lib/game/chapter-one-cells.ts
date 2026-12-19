import { LEGACY_ROUTE } from '@/lib/game/season-route';
import type { CellView } from '@/lib/types';

function isChapterOneCell(cell: unknown): cell is CellView {
  if (!cell || typeof cell !== 'object') return false;
  const { idx, kind, mechanicCode } = cell as Partial<CellView>;
  return typeof idx === 'number' && Number.isInteger(idx)
    && idx >= LEGACY_ROUTE.firstCell && idx <= LEGACY_ROUTE.lastCell
    && (kind === 'plain' || kind === 'event' || kind === 'start' || kind === 'finish')
    && (mechanicCode === null || typeof mechanicCode === 'string');
}

/** A cached public snapshot can predate the current cell projection. Never render it as a complete board. */
export function hasCompleteChapterOne(input: unknown): boolean {
  if (!Array.isArray(input)) return false;
  const cells = input.filter(isChapterOneCell);
  const count = LEGACY_ROUTE.lastCell - LEGACY_ROUTE.firstCell + 1;
  return cells.length === count && new Set(cells.map((cell) => cell.idx)).size === count;
}

/** Never send Chapter II coordinates to the Chapter I marker layer. */
export function chapterOneCells(input: readonly CellView[]): CellView[] {
  return input.filter(isChapterOneCell).sort((a, b) => a.idx - b.idx);
}
