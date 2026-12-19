'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import { claimRacerPack } from '@/lib/repo/promotion-rewards';
import { invalidateSeasonSnapshotCache } from '@/lib/repo/season';

const inputSchema = z.object({
  seasonId: z.uuid(),
  chapter: z.number().int().min(2).max(5),
  reward: z.literal('racer_pack'),
}).strict();

export async function choosePromotionRewardAction(input: unknown) {
  try {
    const env = serverEnv();
    if (!env.databaseUrl || !env.winterPromotionsEnabled) throw new AppError('CHAPTER_NOT_OPEN');
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const { seasonId, chapter } = parsed.data;
    const claim = await db().begin((tx) => claimRacerPack(tx, seasonId, viewer.profileId, chapter));
    invalidateSeasonSnapshotCache(viewer.profileId);
    revalidatePath('/', 'layout');
    return { ok: true as const, ...claim };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-promotions] claim failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}
