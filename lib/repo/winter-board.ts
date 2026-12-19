import type { Sql } from 'postgres';
import { z } from 'zod';
import { LARGE_SEASON_ROUTE } from '@/lib/game/season-route';
import type { WinterBoardView } from '@/lib/types';
import boardSource from '@/data/boards/winter-capital-v1.json';

const cell = z.discriminatedUnion('kind', [
  z.object({
    idx: z.number().int(),
    kind: z.literal('event'),
    mechanicCode: z.string().regex(/^(0[1-9]|[1-4][0-9]|5[0-4])$/),
    secret: z.boolean(),
  }),
  z.object({
    idx: z.number().int(),
    kind: z.enum(['start', 'plain', 'finish']),
    mechanicCode: z.null(),
    secret: z.literal(false),
  }),
]);

/** Private configuration. The browser only needs geometry and projected cells. */
export const winterBoard = z.object({
  version: z.literal('winter-capital-v1'),
  chapter: z.literal(2),
  mode: z.literal('inactive'),
  districts: z.array(z.object({
    id: z.number().int(),
    name: z.string().min(1),
    first: z.number().int(),
    last: z.number().int(),
  })),
  cells: z.array(cell),
}).parse(boardSource);

export function winterBoardCellsForDisplay(revealedCells: ReadonlySet<number>) {
  return winterBoard.cells.map(({ idx, kind, mechanicCode, secret }) => ({
    idx,
    kind,
    mechanicCode: secret && !revealedCells.has(idx) ? 'secret' : mechanicCode,
  }));
}

/** Chapter II becomes public after the first persisted entry in the same large season. */
export async function loadVisibleWinterBoard(sql: Sql, seasonId: string): Promise<WinterBoardView | undefined> {
  const [unlocked] = await sql<{ unlocked: boolean }[]>`
    select exists (
      select 1
        from season_chapter_entries entry
        join seasons s on s.id = entry.season_id
       where entry.season_id = ${seasonId}
         and entry.chapter = ${winterBoard.chapter}
         and s.route_version = ${LARGE_SEASON_ROUTE.version}
         and s.status = 'active'
    ) as unlocked
  `;
  if (!unlocked?.unlocked) return undefined;
  return {
    version: winterBoard.version,
    chapter: winterBoard.chapter,
    cells: winterBoardCellsForDisplay(new Set()),
  };
}
