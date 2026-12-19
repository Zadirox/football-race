'use server';

import { z } from 'zod';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import { markPromotionNoticeShown, reservePromotionNotice } from '@/lib/repo/promotion-notice';

const noticeSchema = z.object({
  seasonId: z.uuid(), chapter: z.number().int().min(2).max(5), leaseToken: z.uuid(),
}).strict();

async function authorize(input: unknown) {
  const env = serverEnv();
  if (!env.databaseUrl || !env.winterPromotionsEnabled || !env.winterTriumphChestsEnabled) throw new AppError('CHAPTER_NOT_OPEN');
  const viewer = await getViewer();
  if (!viewer) throw new AppError('AUTH_REQUIRED');
  if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
  const payload = noticeSchema.safeParse(input);
  if (!payload.success) throw new AppError('INVALID_INPUT');
  return { ...payload.data, profileId: viewer.profileId };
}

export async function reservePromotionNoticeAction(input: unknown) {
  try {
    const key = await authorize(input);
    return { ok: true as const, state: await db().begin((tx) => reservePromotionNotice(tx, key)) };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[promotion-notice] reserve failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function markPromotionNoticeShownAction(input: unknown) {
  try {
    const key = await authorize(input);
    await db().begin((tx) => markPromotionNoticeShown(tx, key));
    return { ok: true as const };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[promotion-notice] acknowledge failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}
