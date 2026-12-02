/**
 * Postgres connection (Supabase).
 *
 * Uses DATABASE_URL when configured. Works for serverless and persistent servers.
 * prepare: false is safe for Supabase poolers.
 */

import postgres from 'postgres';
import { serverEnv } from '@/lib/env';

export type Db = ReturnType<typeof postgres>;

let client: Db | null = null;

export function db(): Db {
  const rawUrl = serverEnv().databaseUrl;
  if (!rawUrl) throw new Error('DATABASE_URL not configured');
  let url = rawUrl;

  // Ensure SSL for Supabase connections unless URL already specifies.
  if (url.includes('supabase.com') || url.includes('supabase.co')) {
    try {
      const u = new URL(url);
      if (!u.searchParams.has('sslmode')) {
        // postgres-js uses ssl option; keep URL clean.
      }
      url = u.toString();
    } catch {
      // keep original
    }
  }

  if (!client) {
    const isSupabase = url.includes('supabase.com') || url.includes('supabase.co');
    client = postgres(url, {
      max: 5,
      prepare: false,
      idle_timeout: 20,
      max_lifetime: 60 * 30,
      connect_timeout: 10,
      keep_alive: 30,
      ssl: isSupabase ? 'require' : undefined,
      connection: {
        statement_timeout: 30000,
        idle_in_transaction_session_timeout: 30000,
      },
      onnotice: () => {},
    });
  }

  return client;
}

export async function closeDb(): Promise<void> {
  const c = client;
  client = null;
  if (!c) return;
  await c.end({ timeout: 5 }).catch(() => {});
}
