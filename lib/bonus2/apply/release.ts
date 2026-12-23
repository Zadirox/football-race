import { AsyncLocalStorage } from 'node:async_hooks';
import type { TransactionSql } from 'postgres';
import type { Db } from '../../db';
import { resolveBonus2FeatureFlags } from '../performance/feature_flags';
import { isBonus2UnifiedAccrualEnabled } from './service';

export const runnerContext=new AsyncLocalStorage<{owner:string;deadline:number}>();
export function timeLeft() {
  const run=runnerContext.getStore();
  return !run || Date.now()<run.deadline;
}

// Отдельный допуск для серверного цикла. Ручные тестовые скрипты остаются локальными.
export function renderRelease(url: string) {
  const env=process.env;
  if (env.RENDER!=='true' || env.NODE_ENV!=='production' || env.BONUS2_LOCAL_MOCK ||
      !env.RENDER_SERVICE_ID || env.BONUS2_RENDER_SERVICE!==env.RENDER_SERVICE_ID) return false;
  const host=new URL(url).hostname;
  return host===env.BONUS2_DB_HOST && (host.endsWith('.supabase.co') || host.endsWith('.pooler.supabase.com'));
}

export async function assertRelease(sql: Db | TransactionSql, mode:'enabled'|'shadow', boundary:string) {
  const flags=resolveBonus2FeatureFlags();
  if (mode!==flags.mode || !flags.allowEngineWrites || !flags.allowBackgroundJobs ||
      boundary!==process.env.BONUS2_ACTIVATION_AT || !Number.isFinite(Date.parse(boundary)) ||
      (mode==='enabled' && (!flags.allowAccrualIntegration || !isBonus2UnifiedAccrualEnabled())))
    throw new Error('Выпуск Bonus 2.0 выключен');
  const [gate]=await sql`select value from public.bonus2_engine_settings where key='b13_release'
    and value->>'mode'=${mode} and value->>'boundary'=${boundary}
    and value->>'service'=${process.env.RENDER_SERVICE_ID ?? ''}
    and not exists(select from public.bonus2_engine_settings where key='bonus2_isolated_test_contour')
    and exists(select from public.bonus2_runner where singleton and owner=${runnerContext.getStore()?.owner??null}
      and expires_at>clock_timestamp() for share)
    for share`;
  if (!gate) throw new Error('Нет допуска целевой БД');
}
