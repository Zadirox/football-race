'use server';

import { z } from 'zod';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { serverEnv } from '@/lib/env';
import { isAppError } from '@/lib/errors';
import { readSquad52, saveSquad52 } from '@/lib/repo/squad-expansion';
import type { SquadSaveResult } from '@/components/squad-expansion/types';

const uuid = z.string().uuid();
const outfield = z.enum(['DEF','MID','FWD','FLEX']);
const slot = z.enum(['GK','DEF','MID','FWD','FLEX']);
const id = uuid.nullable();
const bench = z.object({ cardId:id, target:slot.nullable() }).strict();
const requestSchema = z.object({
  matchId:uuid, requestId:uuid, expectedRevision:z.number().int().min(0).max(2147483646),
  draft:z.object({
    main:z.object({ GK:id, DEF:id, MID:id, FWD:id, FLEX:id }).strict(),
    bench:z.tuple([bench,bench]), primaryOutfield:z.tuple([outfield,outfield]),
  }).strict(),
}).strict();

async function viewerScope() {
  const viewer = await getViewer();
  if (!serverEnv().cardsEnabled || !viewer || !['admin','player'].includes(viewer.role)) return null;
  const [season] = await db()<{ id: string }[]>`
    select id from public.seasons where status='active' order by starts_on desc limit 1
  `;
  return season ? { profileId:viewer.profileId, seasonId:season.id } : null;
}

export async function readSquad52Action(matchId: string) {
  const scope = await viewerScope();
  if (!scope || !uuid.safeParse(matchId).success) throw new Error('Состав недоступен');
  return (await readSquad52({ ...scope, matchId })).snapshot;
}

export async function saveSquad52Action(input: unknown): Promise<SquadSaveResult> {
  const parsed = requestSchema.safeParse(input);
  const scope = parsed.success ? await viewerScope() : null;
  if (!parsed.success || !scope) return { ok:false, revision:0, status:'invalid', message:'Состав недоступен или содержит неверные данные' };
  const { matchId, ...request } = parsed.data;
  try {
    return await saveSquad52({ ...scope, matchId }, request);
  } catch (error) {
    if (isAppError(error)) return { ok:false, revision:request.expectedRevision, status:'invalid', message:error.message };
    // Connection loss can happen after commit. The client preserves the same request ID.
    console.error('Ошибка сохранения состава 5+2', error instanceof Error ? error.name : 'unknown');
    return { ok:false, revision:request.expectedRevision, status:'retry', message:'Проверь, сохранился ли состав на сервере' };
  }
}
