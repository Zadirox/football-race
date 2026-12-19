import { randomUUID } from 'node:crypto';
import { expect, test } from 'vitest';
import postgres from 'postgres';

const url = process.env.WINTER_CAPITAL_TEST_DB;
test.skipIf(!url)('cold cache is readable only by server and self-insert cannot create an admin', async () => {
  if (!url || new URL(url).hostname !== '127.0.0.1' || !new URL(url).pathname.startsWith('/footballrace_regression')) throw Error('local regression only');
  const sql = postgres(url, { max: 1 });
  try {
    expect(await sql`select payload from season_snapshot_cache where cache_key = ${randomUUID()}`).toHaveLength(0);
    for (const role of ['anon', 'authenticated']) {
      const [rights] = await sql`select has_table_privilege(${role}, 'public.season_snapshot_cache', 'SELECT, INSERT, UPDATE, DELETE') as access`;
      expect(rights?.access).toBe(false);
    }
    const id = randomUUID();
    await expect(sql.begin(async tx => {
      await tx`insert into auth.users(id) values (${id})`;
      await tx`select set_config('request.jwt.claim.sub', ${id}, true)`;
      await tx`set local role authenticated`;
      await tx`insert into profiles(id,nickname,role) values (${id},${id.slice(0,16)},'admin')`;
      throw new Error('unexpected self promotion');
    })).rejects.toMatchObject({ code: '42501' });
  } finally { await sql.end(); }
});
