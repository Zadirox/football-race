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

  // Stable production config: tx pooler (6543) + explicit SSL.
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
      max: 1,
      prepare: false,
      idle_timeout: 20,
      max_lifetime: 60 * 5,
      connect_timeout: 10,
      keep_alive: 30,
      ssl: 'require',
      connection: {
        statement_timeout: 25000,
        idle_in_transaction_session_timeout: 25000,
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
  await c.end({ timeout: 2 }).catch(() => {});
}
