import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { loadSeasonSnapshot, invalidateSeasonSnapshotCache } from '@/lib/repo/season';
import { closeDb, db } from '@/lib/db';
import { buildDemoSnapshot } from '@/lib/demo/snapshot';

vi.mock('@/lib/auth/session', () => ({ getViewer: async () => null }));

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('a real precomputed snapshot with no Chapter I cells is replaced by the selected active season cells', async () => {
  const url = new URL(connection!);
  expect(url.hostname).toBe('127.0.0.1');
  expect(url.pathname.startsWith('/footballrace_regression')).toBe(true);
  vi.stubEnv('DATABASE_URL', connection);
  const sql = db();
  const season = randomUUID();
  const cacheKey = 'season:public:v1';

  try {
    expect(await sql`select cache_key from season_snapshot_cache where cache_key = ${cacheKey}`).toHaveLength(0);
    await sql.begin(async (tx) => {
      await tx`
        insert into seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
        values (${season}, ${season}, 'Глава I: регрессия кэша', date '9999-04-01', date '9999-04-30', 1, 'large-season-v1', 'active')
      `;
      await tx`
        insert into cells (season_id, idx, kind, mechanic_code)
        select ${season}::uuid, n, case when n=1 then 'start' when n=80 then 'finish' when n=12 then 'event' else 'plain' end,
               case when n=12 then '01' else null end
          from generate_series(1, 81) as n
      `;
      const sample = buildDemoSnapshot();
      const incomplete = { ...sample, season: { ...sample.season, id: season }, players: [], cells: [] };
      await tx`insert into season_snapshot_cache (cache_key, payload) values (${cacheKey}, ${tx.json(incomplete as any)})`;
    });
    const snapshot = await loadSeasonSnapshot();
    expect(snapshot.season.id).toBe(season);
    expect(snapshot.degraded).not.toBe(true);
    expect(snapshot.cells.map((cell) => cell.idx)).toEqual(Array.from({ length: 80 }, (_, i) => i + 1));
    expect(snapshot.cells.find((cell) => cell.idx === 12)).toMatchObject({ kind: 'event', mechanicCode: '01' });
    expect(snapshot.winterBoard).toBeUndefined();
  } finally {
    await sql`delete from season_snapshot_cache where cache_key = ${cacheKey} and payload::jsonb->'season'->>'id' = ${season}`;
    await sql`delete from cells where season_id = ${season}`;
    await sql`delete from seasons where id = ${season}`;
    invalidateSeasonSnapshotCache();
    await closeDb();
    vi.unstubAllEnvs();
  }
});
