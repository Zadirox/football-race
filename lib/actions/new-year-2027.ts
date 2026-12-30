'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getViewer } from '@/lib/auth/session';
import { AppError, isAppError } from '@/lib/errors';
import { hasDatabase } from '@/lib/env';
import { claimHolidayNotice, getNewYearCampaignSnapshot, markGreetingSeen, recordNewYearVisit, updateNewYearGreetingConfig, getNewYearOrganizerDiagnostics } from '@/lib/repo/new-year-2027';

export type NewYearActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; message: string; code?: string };

function toResult(error: unknown): NewYearActionResult<never> {
  if (isAppError(error)) return { ok: false, code: error.code, message: error.message };
  console.error('New year campaign error:', error);
  return { ok: false, message: 'Не удалось выполнить действие новогодней программы.' };
}

export async function getMyNewYearCampaignAction(): Promise<NewYearActionResult<Awaited<ReturnType<typeof getNewYearCampaignSnapshot>>>> {
  if (!hasDatabase()) return { ok: false, code: 'CONFIG_MISSING', message: 'Демо-режим: новогодняя программа недоступна без базы.' };
  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    const data = await getNewYearCampaignSnapshot(db(), { profileId: viewer.profileId, now: new Date() });
    return { ok: true, data };
  } catch (error) {
    return toResult(error);
  }
}

export async function recordMyNewYearVisitAction(): Promise<NewYearActionResult<{ mskDate: string; curfewAwarded: boolean }>> {
  if (!hasDatabase()) return { ok: false, code: 'CONFIG_MISSING', message: 'Демо-режим: действие недоступно без базы.' };
  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role === 'spectator') return { ok: true, data: { mskDate: '', curfewAwarded: false } };
    const result = await db().begin(async (tx) => {
      return await recordNewYearVisit(tx, { profileId: viewer.profileId, now: new Date(), source: 'app' });
    });
    // This action mounts before the sibling streamed layout has hydrated.
    // A repeat visit (or a day outside the event) does not change anything visible.
    if (result.curfewAwarded || result.holidayVisitCounted) revalidatePath('/', 'layout');
    return { ok: true, data: { mskDate: result.mskDate, curfewAwarded: result.curfewAwarded } };
  } catch (error) {
    return toResult(error);
  }
}

export async function markMyNewYearGreetingSeenAction(): Promise<NewYearActionResult> {
  if (!hasDatabase()) return { ok: false, code: 'CONFIG_MISSING', message: 'Демо-режим: действие недоступно без базы.' };
  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    await db().begin(async (tx) => {
      await markGreetingSeen(tx, { profileId: viewer.profileId, now: new Date() });
    });
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

export async function claimMyHolidayNoticeAction(): Promise<NewYearActionResult<{ claimed: boolean; retryAfterMs: number | null }>> {
  if (!hasDatabase()) return { ok: true };
  try {
    const viewer = await getViewer();
    if (!viewer || viewer.role === 'spectator') return { ok: true };
    const data = await db().begin(async tx => {
      const [clock] = await tx<{ now: Date }[]>`select clock_timestamp() as now`;
      if (!clock) throw new AppError('CONFIG_MISSING');
      return claimHolidayNotice(tx, viewer.profileId, clock.now);
    });
    return { ok: true, data };
  } catch (error) {
    return toResult(error);
  }
}

export async function getNewYearOrganizerDiagnosticsAction(): Promise<NewYearActionResult<any>> {
  if (!hasDatabase()) return { ok: false, code: 'CONFIG_MISSING', message: 'Праздничное событие недоступно.' };
  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role !== 'admin') throw new AppError('FORBIDDEN', 'Изменить праздник может только администратор.');
    const data = await getNewYearOrganizerDiagnostics(db(), new Date());
    return { ok: true, data };
  } catch (error) {
    return toResult(error);
  }
}

export async function updateNewYearGreetingConfigAction(input: { title: string; body: string; signature: string }): Promise<NewYearActionResult> {
  if (!hasDatabase()) return { ok: false, code: 'CONFIG_MISSING', message: 'Демо-режим: действие недоступно без базы.' };
  try {
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role !== 'admin') throw new AppError('FORBIDDEN', 'Только организатор может менять поздравление.');
    await updateNewYearGreetingConfig(db(), { title: input.title, body: input.body, signature: input.signature, updatedBy: viewer.profileId });
    revalidatePath('/', 'layout');
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}
