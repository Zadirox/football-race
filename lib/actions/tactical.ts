'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { getViewer } from '@/lib/auth/session';
import { AppError, isAppError } from '@/lib/errors';
import { hasDatabase } from '@/lib/env';
import { invalidateSeasonSnapshotCache } from '@/lib/repo/season';
import { applyCleanse, applyTrip, assertTacticalsEnabled, setAutoShieldEnabled, tacticalFeatureEnabled } from '@/lib/repo/tactical-applications';
import { closePending, lockPending, lockPlayer } from '@/lib/repo/game-tx';
import { resolveSecondChance } from '@/lib/repo/tactical-applications';

export type TacticalActionResult =
  | { ok: true; reused?: boolean; message?: string }
  | { ok: false; message: string; code?: string };

function toResult(error: unknown): TacticalActionResult {
  if (isAppError(error)) return { ok: false, code: error.code, message: error.message };
  console.error('Tactical action error:', error);
  return { ok: false, message: 'Не удалось применить тактический предмет.' };
}

function demoOnly(): TacticalActionResult {
  return { ok: false, code: 'CONFIG_MISSING', message: 'Демо-режим: действие недоступно без базы.' };
}

function revalidateGame() {
  invalidateSeasonSnapshotCache();
  revalidatePath('/', 'layout');
}

async function requireViewer() {
  const viewer = await getViewer();
  if (!viewer) throw new AppError('AUTH_REQUIRED');
  if (viewer.role === 'spectator') throw new AppError('FORBIDDEN', 'Зрителю это недоступно.');
  return viewer;
}

async function getActiveSeasonId(): Promise<string> {
  const rows = await db()<Array<{ id: string }>>`select id from public.seasons where status='active' limit 1`;
  const id = rows[0]?.id;
  if (!id) throw new AppError('NOT_FOUND', 'Активный сезон не найден.');
  return id;
}

export async function toggleAutoShieldAction(input: { enabled: boolean }): Promise<TacticalActionResult> {
  if (!hasDatabase()) return demoOnly();
  try {
    const viewer = await requireViewer();
    const seasonId = await getActiveSeasonId();
    await setAutoShieldEnabled(db(), { seasonId, profileId: viewer.profileId, enabled: !!input.enabled });
    revalidateGame();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

export async function useCleanseAction(input: { effectCode: string; idempotencyKey: string }): Promise<TacticalActionResult> {
  if (!hasDatabase()) return demoOnly();
  try {
    const viewer = await requireViewer();
    const seasonId = await getActiveSeasonId();
    const now = new Date();
    const key = input.idempotencyKey?.trim() || crypto.randomUUID();
    await db().begin(async (tx) => {
      await applyCleanse(tx, { seasonId, profileId: viewer.profileId, effectCode: input.effectCode, now, idempotencyKey: key });
    });
    revalidateGame();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

export async function useTripAction(input: { targetProfileId: string; idempotencyKey: string }): Promise<TacticalActionResult> {
  if (!hasDatabase()) return demoOnly();
  try {
    const viewer = await requireViewer();
    const seasonId = await getActiveSeasonId();
    const now = new Date();
    const key = input.idempotencyKey?.trim() || crypto.randomUUID();
    await db().begin(async (tx) => {
      await applyTrip(tx, { seasonId, profileId: viewer.profileId, targetProfileId: input.targetProfileId, now, idempotencyKey: key });
    });
    revalidateGame();
    return { ok: true };
  } catch (error) {
    return toResult(error);
  }
}

export async function resolveSecondChanceAction(input: { pendingId: string; choice: 'keep' | 'reroll' }): Promise<TacticalActionResult & { stale?: boolean; finalBase?: number; finalValue?: number; finalTo?: number; eventText?: string; usedReroll?: boolean }> {
  if (!hasDatabase()) return demoOnly();
  try {
    const viewer = await requireViewer();
    const now = new Date();
    const result = await db().begin(async (tx) => {
      const [row] = await tx<any[]>`
        select id, season_id, profile_id, event_id, kind, payload, expires_at, resolved_at
          from public.pending_actions
         where id = ${input.pendingId} and profile_id = ${viewer.profileId}
         for update
      `;
      if (!row) throw new AppError('EVENT_NOT_CHOOSABLE');
      const pending = { ...row, payload: (row.payload && typeof row.payload === 'object') ? row.payload : {} };
      if (pending.kind !== 'second_chance') throw new AppError('EVENT_NOT_CHOOSABLE');

      // Idempotent: already resolved.
      if (pending.resolved_at !== null) {
        const p = pending.payload as any;
        return { ok: true as const, stale: true as const, finalBase: p.finalBase, finalValue: p.finalValue, usedReroll: p.choice === 'reroll' };
      }

      const expired = new Date(pending.expires_at).getTime() <= now.getTime();
      const choice = expired ? 'keep' : input.choice;
      const source = expired ? 'timeout' : 'manual';
      const ctx = await lockPlayer(tx, pending.season_id, viewer.profileId);
      const r = await resolveSecondChance(tx, { pending, ctx, choice, now, source });
      return r;
    });
    revalidateGame();
    return { ok: true, ...(result as any) };
  } catch (error) {
    return toResult(error);
  }
}
