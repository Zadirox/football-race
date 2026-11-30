/**
 * Пул к базе Supabase (Postgres).
 *
 * Подключение создаётся лениво: в демо-режиме `DATABASE_URL` нет, и модуль
 * никто не трогает. `prepare: false` обязателен для transaction pooler
 * Supabase (pgbouncer не поддерживает prepared statements).
 */

import postgres from 'postgres';
import { serverEnv } from '@/lib/env';

export type Db = ReturnType<typeof postgres>;

let client: Db | null = null;

/** Клиент БД. Бросает, если `DATABASE_URL` не задан — вызывать только под `hasDatabase()`. */
export function db(): Db {
  const rawUrl = serverEnv().databaseUrl;
  if (!rawUrl) throw new Error('DATABASE_URL не задан: база не подключена');
  // Supabase pooler transaction mode (6543): avoids session-mode pool_size exhaustion (EMAXCONNSESSION).
  // Session-level settings/advisory locks are unreliable in tx mode; sync uses best-effort locking.
  let url = rawUrl;
  if (url.includes('pooler.supabase.com')) {
    url = url.replace('pooler.supabase.com:5432', 'pooler.supabase.com:6543');
    try {
      const u = new URL(url);
      u.searchParams.delete('sslmode');
      u.searchParams.delete('pgbouncer');
      url = u.toString();
    } catch { /* keep original */ }
  }

  if (!client) {
    client = postgres(url, {
      // Supavisor session mode has tight pool_size; release slots fast in serverless.
      max: 1,
      prepare: false,
      idle_timeout: 2,
      max_lifetime: 15,
      connect_timeout: 5,
      keep_alive: 30,
      // Supabase pooler требует SSL; явный ssl избегает зависаний на negotiation.
      ssl: 'require',
      // Не даём запросам зависать бесконечно; keepalive помогает быстрее обнаружить мёртвого клиента.
      connection: {
        statement_timeout: 20000,
        idle_in_transaction_session_timeout: 20000,
      },
      onnotice: () => {},
    });
  }

  return client;
}

/** Закрыть пул (скрипты, тесты, cron). Всегда сбрасываем client, чтобы мёртвое соединение не переиспользовалось. */
export async function closeDb(): Promise<void> {
  const c = client;
  client = null;
  if (!c) return;
  await c.end({ timeout: 5 }).catch(() => {});
}
