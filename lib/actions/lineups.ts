'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/lib/db';
import { getViewer } from '@/lib/auth/session';
import { hasDatabase, serverEnv } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import { removeLineupSlot, upsertLineupSlot } from '@/lib/repo/lineups';
import { recordAchievementProgressSafe } from '@/lib/repo/achievements';

async function getActiveSeasonId(): Promise<string | null> {
  const rows = await db()<{ id: string }[]>`
    select id
      from seasons
     where status = 'active'
     order by starts_on desc
     limit 1
  `;
  return rows[0]?.id ?? null;
}

const lineupSlotSchema = z.object({
  matchId: z.string().uuid(),
  slot: z.enum(['GK', 'OF1', 'OF2']),
  cardInstanceId: z.string().uuid(),
});

const removeSlotSchema = z.object({
  matchId: z.string().uuid(),
  slot: z.enum(['GK', 'OF1', 'OF2']),
});

export type LineupActionResult = { ok: boolean; message: string };

function invalidInput(error: unknown): LineupActionResult | null {
  if (typeof error !== 'object' || error === null || !('issues' in error)) return null;
  const issues = (error as { issues: Array<{ path: Array<string | number>; message: string }> }).issues;
  const first = issues[0];
  return { ok: false, message: `Проверь данные: ${first?.message ?? 'некорректный ввод'}` };
}

export async function saveLineupSlotAction(input: unknown): Promise<LineupActionResult> {
  if (!serverEnv().cardsEnabled) return { ok: false, message: 'Раздел карточек и составов временно недоступен' };
  if (!hasDatabase()) return { ok: false, message: 'Демо-режим: база не подключена' };

  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');

    const parsed = lineupSlotSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь данные' };

    const seasonId = await getActiveSeasonId();
    if (!seasonId) throw new AppError('CONFIG_MISSING', 'Нет активного сезона');

    await upsertLineupSlot({ ...parsed.data, profileId: viewer.profileId, seasonId });
    if (serverEnv().achievementsEnabled) {
      const [countRow] = await db()<{ n: number | string }[]>`
        select count(*)::int as n
        from lineup_slots
        where profile_id = ${viewer.profileId}
      `;
      const totalLineupSlots = Number(countRow?.n ?? 0);
      await recordAchievementProgressSafe({
        profileId: viewer.profileId,
        seasonId,
        metric: 'lineups_saved',
        value: Number.isFinite(totalLineupSlots) ? totalLineupSlots : 0,
        absolute: true,
      });
    }
    revalidatePath('/lineups');
    revalidatePath('/collection');
    return { ok: true, message: 'Состав сохранён' };
  } catch (error) {
    if (isAppError(error)) return { ok: false, message: `${error.code}: ${error.message}` };
    console.error('Не удалось сохранить слот состава:', error);
    return { ok: false, message: (error as Error)?.message ?? 'Не удалось сохранить состав' };
  }
}

export async function removeLineupSlotAction(input: unknown): Promise<LineupActionResult> {
  if (!serverEnv().cardsEnabled) return { ok: false, message: 'Раздел карточек и составов временно недоступен' };
  if (!hasDatabase()) return { ok: false, message: 'Демо-режим: база не подключена' };

  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');

    const parsed = removeSlotSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error) ?? { ok: false, message: 'Проверь данные' };

    await removeLineupSlot({ ...parsed.data, profileId: viewer.profileId });
    revalidatePath('/lineups');
    return { ok: true, message: 'Слот очищен' };
  } catch (error) {
    if (isAppError(error)) return { ok: false, message: `${error.code}: ${error.message}` };
    console.error('Не удалось очистить слот состава:', error);
    return { ok: false, message: (error as Error)?.message ?? 'Не удалось очистить слот' };
  }
}