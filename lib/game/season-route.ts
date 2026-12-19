/** Route boundaries are versioned independently from any particular season's cells. */
const amateur = { chapter: 1, division: 'amateur', firstCell: 1, lastCell: 80 } as const;

export const LEGACY_ROUTE = {
  version: 'legacy-v1',
  firstCell: amateur.firstCell,
  lastCell: amateur.lastCell,
  chapters: [amateur],
} as const;

/** Catalogue for the large season. Chapters without content remain unavailable. */
export const LARGE_SEASON_ROUTE = {
  version: 'large-season-v1',
  chapters: [
    { ...amateur, contentAvailable: true },
    { chapter: 2, division: 'professional', firstCell: 81, lastCell: 160, contentAvailable: true },
    { chapter: 3, division: 'master', firstCell: 161, lastCell: 240, contentAvailable: false },
    { chapter: 4, division: 'elite', firstCell: 241, lastCell: 320, contentAvailable: false },
    { chapter: 5, division: 'legend', firstCell: 321, lastCell: 400, contentAvailable: false },
  ],
} as const;

export const WINTER_CHAPTER = LARGE_SEASON_ROUTE.chapters[1];

type RouteChapter = (typeof LARGE_SEASON_ROUTE.chapters)[number];
export type SeasonChapter = Omit<RouteChapter, 'contentAvailable'> & { contentAvailable: boolean };

export type SeasonAdvance = {
  position: number;
  unusedSteps: number;
  enteredChapters: SeasonChapter['chapter'][];
  waitingForChapter: SeasonChapter['chapter'] | null;
  finished: boolean;
};

function chapterForPosition(position: number, chapters: readonly SeasonChapter[]): SeasonChapter {
  const chapter = chapters.find(({ firstCell, lastCell }) => position >= firstCell && position <= lastCell);
  if (!Number.isInteger(position) || !chapter?.contentAvailable) {
    throw new RangeError('Position is outside the open season route');
  }
  return chapter;
}

/** Settles a forward move against the open route. Previously saved steps can be passed back here. */
export function planSeasonAdvance(
  position: number,
  steps: number,
  chapters: readonly SeasonChapter[] = LARGE_SEASON_ROUTE.chapters,
): SeasonAdvance {
  if (!Number.isSafeInteger(steps) || steps < 0) throw new RangeError('Steps must be a non-negative integer');

  const current = chapterForPosition(position, chapters);
  const nextClosed = chapters.find(({ contentAvailable }) => !contentAvailable);
  const routeEnd = chapters.at(-1)!.lastCell;
  const openEnd = nextClosed ? nextClosed.firstCell - 1 : routeEnd;
  if (position > openEnd) throw new RangeError('Position is beyond a closed chapter');

  const advanced = Math.min(steps, openEnd - position);
  const destination = position + advanced;
  const waitingForChapter = destination === openEnd ? nextClosed?.chapter ?? null : null;
  return {
    position: destination,
    unusedSteps: waitingForChapter === null ? 0 : steps - advanced,
    enteredChapters: chapters
      .filter(({ chapter, firstCell }) => chapter > current.chapter && firstCell <= destination)
      .map(({ chapter }) => chapter),
    waitingForChapter,
    finished: destination === routeEnd,
  };
}

/** A forced rollback cannot take away a chapter the player has entered. */
export function planSeasonRollback(position: number, steps: number): number {
  if (!Number.isSafeInteger(steps) || steps < 0) throw new RangeError('Steps must be a non-negative integer');
  const current = chapterForPosition(position, LARGE_SEASON_ROUTE.chapters);
  return Math.max(current.firstCell, position - steps);
}
