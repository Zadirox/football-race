import 'server-only';

import type { Sql, TransactionSql } from 'postgres';
import { serverEnv } from '@/lib/env';
import { AppError } from '@/lib/errors';
import { WINTER_CHAPTER } from '@/lib/game/season-route';
import { parseWinterPassStart, winterPassDay, type WinterPassDay, type WinterPassView } from '@/lib/game/winter-pass-calendar';
import type { PlayerContext } from '@/lib/repo/game-tx';

function eventStart(): string | null {
  const { winterPassEnabled, winterPassStartDate } = serverEnv();
  if (!winterPassEnabled) return null;
  if (!winterPassStartDate || parseWinterPassStart(winterPassStartDate) === undefined) {
    throw new AppError('CONFIG_MISSING', 'Зимний пропуск пока не настроен. Кубики в запасе.');
  }
  return winterPassStartDate;
}

async function windowFromDatabase(sql: Sql | TransactionSql): Promise<WinterPassDay | null> {
  const start = eventStart();
  if (!start) return null;
  const [clock] = await sql<{ now: Date }[]>`select clock_timestamp() as now`;
  return winterPassDay(start, clock!.now);
}

async function remaining(sql: Sql | TransactionSql, seasonId: string, profileId: string, window: WinterPassDay): Promise<number | null> {
  if (window.allowance === null) return null;
  const [row] = await sql<{ n: number }[]>`
    select count(*)::int as n from public.season_winter_pass_rolls
    where season_id=${seasonId} and profile_id=${profileId}
      and event_start=${window.startDate}::date and game_day=${window.gameDate}::date
  `;
  return Math.max(0, window.allowance - (row?.n ?? 0));
}

export async function readWinterPass(sql: Sql, seasonId: string, profileId: string): Promise<WinterPassView | null> {
  const window = await windowFromDatabase(sql);
  return window ? { ...window, remaining: await remaining(sql, seasonId, profileId, window) } : null;
}

/** Must run in the locked player's roll transaction, after replay detection. */
export async function checkWinterPassForRoll(tx: TransactionSql, ctx: PlayerContext): Promise<WinterPassDay | null> {
  if (!ctx.largeSeason || ctx.position < WINTER_CHAPTER.firstCell || ctx.position > WINTER_CHAPTER.lastCell) return null;
  const window = await windowFromDatabase(tx);
  if (!window || window.allowance === null) return null;
  if (await remaining(tx, ctx.seasonId, ctx.profileId, window) === 0) throw new AppError('WINTER_PASS_EXHAUSTED');
  return window;
}

export async function spendWinterPass(tx: TransactionSql, ctx: PlayerContext, rollId: string, window: WinterPassDay): Promise<void> {
  await tx`
    insert into public.season_winter_pass_rolls (roll_id, season_id, profile_id, event_start, game_day)
    values (${rollId}, ${ctx.seasonId}, ${ctx.profileId}, ${window.startDate}::date, ${window.gameDate}::date)
  `;
}
