'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import { isWinterEquipmentId, WINTER_EQUIPMENT_SLOTS, winterEquipmentSlot, type WinterEquipmentIntent, type WinterEquipmentReceipt } from '@/lib/game/winter-equipment-contract';
import { applyWinterEquipmentIntent, loadWinterCosmeticSnapshot } from '@/lib/repo/winter-cosmetics';
import { setChristmasThiefAura } from '@/lib/repo/winter-aura';
import { invalidateSeasonSnapshotCache } from '@/lib/repo/season';

const IntentSchema = z.object({
  revision: z.string().trim().min(1).max(128),
  slot: z.enum(WINTER_EQUIPMENT_SLOTS),
  op: z.enum(['equip', 'unequip']),
  itemId: z.string().min(1).max(64),
}).superRefine((value, ctx) => {
  if (!isWinterEquipmentId(value.itemId)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['itemId'], message: 'Предмет не найден.' });
    return;
  }
  if (winterEquipmentSlot(value.itemId) !== value.slot) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['slot'], message: 'Слот предмета не совпадает.' });
  }
});

async function requireCosmeticsViewer() {
  const env = serverEnv();
  if (!env.databaseUrl || !env.winterCosmeticsEnabled) throw new AppError('FORBIDDEN');
  const viewer = await getViewer();
  if (!viewer) throw new AppError('AUTH_REQUIRED');
  if (viewer.role === 'spectator') throw new AppError('FORBIDDEN');
  return viewer;
}

export async function getMyWinterEquipmentAction() {
  try {
    const viewer = await requireCosmeticsViewer();
    const snapshot = await loadWinterCosmeticSnapshot(db(), viewer.profileId);
    return { ok: true as const, snapshot };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-cosmetics] snapshot failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}

export async function equipWinterEquipmentAction(input: unknown): Promise<WinterEquipmentReceipt> {
  try {
    const viewer = await requireCosmeticsViewer();
    const parsed = IntentSchema.safeParse(input);
    if (!parsed.success) {
      return { source: 'server', kind: 'rejected', message: parsed.error.issues[0]?.message ?? 'Недопустимый запрос.' };
    }
    const intent = parsed.data as WinterEquipmentIntent;
    const snapshot = await db().begin((tx) => applyWinterEquipmentIntent(tx, viewer.profileId, intent));
    invalidateSeasonSnapshotCache();
    revalidatePath('/', 'layout');
    return { source: 'server', kind: 'accepted', snapshot };
  } catch (error) {
    if (isAppError(error)) {
      if (error.code === 'AUTH_REQUIRED' || error.code === 'FORBIDDEN') {
        return { source: 'server', kind: 'rejected', message: error.message };
      }
      // On conflict/stale state, include current authoritative snapshot for recovery.
      try {
        const viewer = await getViewer();
        if (viewer && (error.code === 'CONFLICT_RETRY' || error.code === 'NOT_FOUND')) {
          const snapshot = await loadWinterCosmeticSnapshot(db(), viewer.profileId);
          return { source: 'server', kind: 'rejected', message: error.message, snapshot };
        }
      } catch {
        // ignore recovery read failure
      }
      return { source: 'server', kind: 'rejected', message: error.message };
    }
    console.error('[winter-cosmetics] equipment failed', error);
    return { source: 'server', kind: 'rejected', message: 'Не удалось изменить слот. Попробуйте ещё раз.' };
  }
}

export async function equipChristmasThiefAuraAction(equipped: unknown) {
  try {
    const viewer = await requireCosmeticsViewer();
    if (typeof equipped !== 'boolean') throw new AppError('INVALID_INPUT');
    await db().begin((tx) => setChristmasThiefAura(tx, viewer.profileId, equipped));
    invalidateSeasonSnapshotCache();
    revalidatePath('/', 'layout');
    return { ok: true as const };
  } catch (error) {
    if (isAppError(error)) return error.toJSON();
    console.error('[winter-cosmetics] equipment failed', error);
    return new AppError('CONFLICT_RETRY').toJSON();
  }
}
