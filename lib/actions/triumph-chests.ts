'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import {
  getOwnTriumphChestResult,
  listOwnTriumphChests,
  listTriumphChestFamilyOptions,
  openTriumphChest,
  selectTriumphChestFamily,
  confirmTriumphChestScoutDraft,
  resolveTriumphChestCaseCollectionChoice,
  ensurePromotionChestAvailable,
} from '@/lib/repo/triumph-chests';
import { invalidateSeasonSnapshotCache } from '@/lib/repo/season';

const chestIdSchema = z.object({ chestId: z.string().uuid() }).strict();
const familySchema = z.enum(['promotion_pack','tactical_set','scout_draft','mystery_case','individuality_set','racer_pack']);
const collectionSchema = z.enum(['national','club']);
const selectSchema = z.object({
  chestId: z.string().uuid(),
  family: familySchema,
  collection: collectionSchema.optional().nullable(),
}).strict();
const draftSchema = z.object({
  chestId: z.string().uuid(),
  pickOptionKeys: z.array(z.string().min(1)).min(1).max(2).optional(),
  pickCardIds: z.array(z.string().uuid()).min(1).max(2).optional(),
}).strict().refine((v) => (v.pickOptionKeys?.length ?? 0) > 0 || (v.pickCardIds?.length ?? 0) > 0, {
  message: 'pickOptionKeys or pickCardIds is required',
});
const caseCollectionSchema = z.object({
  chestId: z.string().uuid(),
  collection: collectionSchema,
}).strict();

const promotionChestSchema = z.object({
  seasonId: z.string().uuid(),
  chapter: z.number().int().min(2).max(5),
}).strict();

function disabled() {
  return new AppError('CHAPTER_NOT_OPEN', 'Сундуки триумфа пока выключены.');
}

export async function listMyTriumphChestsAction() {
  try {
    const env = serverEnv();
    if (!env.databaseUrl || !env.winterTriumphChestsEnabled) throw disabled();
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    const chests = await listOwnTriumphChests(db(), viewer.profileId);
    return { ok: true as const, chests };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[triumph-chests] list failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function ensureAndOpenPromotionTriumphChestAction(input: unknown) {
  try {
    const env = serverEnv();
    if (!env.databaseUrl || !env.winterTriumphChestsEnabled) throw disabled();
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
    const parsed = promotionChestSchema.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const result = await db().begin(async (tx) => {
      const chest = await ensurePromotionChestAvailable(tx, {
        seasonId: parsed.data.seasonId,
        profileId: viewer.profileId,
        chapter: parsed.data.chapter,
      });
      return openTriumphChest(tx, { chestId: chest.id, profileId: viewer.profileId });
    });
    return { ok: true as const, ...result };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[triumph-chests] ensure promotion failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function getMyTriumphChestResultAction(input: unknown) {
  try {
    const env = serverEnv();
    if (!env.databaseUrl || !env.winterTriumphChestsEnabled) throw disabled();
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    const parsed = chestIdSchema.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const result = await getOwnTriumphChestResult(db(), viewer.profileId, parsed.data.chestId);
    if (!result) throw new AppError('NOT_FOUND', 'Сундук не найден.');
    return { ok: true as const, ...result };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[triumph-chests] get failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function openMyTriumphChestAction(input: unknown) {
  try {
    const env = serverEnv();
    if (!env.databaseUrl || !env.winterTriumphChestsEnabled) throw disabled();
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
    const parsed = chestIdSchema.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const result = await db().begin((tx) => openTriumphChest(tx, { chestId: parsed.data.chestId, profileId: viewer.profileId }));
    return { ok: true as const, ...result };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[triumph-chests] open failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function listMyTriumphChestOptionsAction(input: unknown) {
  try {
    const env = serverEnv();
    if (!env.databaseUrl || !env.winterTriumphChestsEnabled) throw disabled();
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
    const parsed = chestIdSchema.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const result = await db().begin((tx) => listTriumphChestFamilyOptions(tx, { chestId: parsed.data.chestId, profileId: viewer.profileId }));
    return { ok: true as const, ...result };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[triumph-chests] options failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function selectTriumphChestFamilyAction(input: unknown) {
  try {
    const env = serverEnv();
    if (!env.databaseUrl || !env.winterTriumphChestsEnabled) throw disabled();
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
    const parsed = selectSchema.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const result = await db().begin((tx) =>
      selectTriumphChestFamily(tx, {
        chestId: parsed.data.chestId,
        profileId: viewer.profileId,
        family: parsed.data.family,
        collection: parsed.data.collection ?? null,
      })
    );
    invalidateSeasonSnapshotCache(viewer.profileId);
    revalidatePath('/', 'layout');
    return { ok: true as const, ...result };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[triumph-chests] select failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function confirmTriumphChestScoutDraftAction(input: unknown) {
  try {
    const env = serverEnv();
    if (!env.databaseUrl || !env.winterTriumphChestsEnabled) throw disabled();
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
    const parsed = draftSchema.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const result = await db().begin((tx) =>
      confirmTriumphChestScoutDraft(tx, {
        chestId: parsed.data.chestId,
        profileId: viewer.profileId,
        pickOptionKeys: parsed.data.pickOptionKeys ?? [],
        pickCardIds: parsed.data.pickCardIds ?? [],
      })
    );
    invalidateSeasonSnapshotCache(viewer.profileId);
    revalidatePath('/', 'layout');
    return { ok: true as const, ...result };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[triumph-chests] draft confirm failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function resolveTriumphChestCaseCollectionAction(input: unknown) {
  try {
    const env = serverEnv();
    if (!env.databaseUrl || !env.winterTriumphChestsEnabled) throw disabled();
    const viewer = await getViewer();
    if (!viewer) throw new AppError('AUTH_REQUIRED');
    if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
    const parsed = caseCollectionSchema.safeParse(input);
    if (!parsed.success) throw new AppError('INVALID_INPUT');
    const result = await db().begin((tx) =>
      resolveTriumphChestCaseCollectionChoice(tx, { chestId: parsed.data.chestId, profileId: viewer.profileId, collection: parsed.data.collection })
    );
    invalidateSeasonSnapshotCache(viewer.profileId);
    revalidatePath('/', 'layout');
    return { ok: true as const, ...result };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[triumph-chests] case collection failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}
