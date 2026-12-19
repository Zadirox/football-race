import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { claimMyAchievementAnnouncementAction } from '@/lib/actions/achievements';
import { db, closeDb } from '@/lib/db';

const actor = vi.hoisted(() => ({ profileId: '' }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
  getViewer: async () => ({ profileId: actor.profileId, nickname: 'Проверка', role: 'player' }),
}));

const conn = process.env.WINTER_CAPITAL_TEST_DB;
test.skipIf(!conn)('одно уведомление на грант при одновременных запросах, только для владельца', async () => {
  const url = new URL(conn!);
  expect(url.hostname).toBe('127.0.0.1');
  expect(url.pathname.startsWith('/footballrace_regression')).toBe(true);
  vi.stubEnv('DATABASE_URL', conn);
  vi.stubEnv('ACHIEVEMENTS_ENABLED', 'true');
  const sql = db();
  const owner = randomUUID(), outsider = randomUUID(), grant = randomUUID(), special = randomUUID();
  try {
    await sql`insert into auth.users (id) values (${owner}), (${outsider})`;
    await sql`insert into profiles (id, nickname) values (${owner}, ${'Тест ' + owner.slice(0,8)}), (${outsider}, ${'Тест ' + outsider.slice(0,8)})`;
    await sql`insert into achievement_grants (id, profile_id, achievement_id, tier, reward_kind) values
      (${grant}, ${owner}, 'fixture_award', 'gold', 'badge'),
      (${special}, ${owner}, 'secret_hunter', 'diamond', 'cosmetic')`;
    actor.profileId = outsider;
    expect(await claimMyAchievementAnnouncementAction(grant)).toEqual({ ok: true, claimed: false });
    actor.profileId = owner;
    const claims = await Promise.all(Array.from({ length: 5 }, () => claimMyAchievementAnnouncementAction(grant)));
    expect(claims.every(reply => reply.ok)).toBe(true);
    expect(claims.filter(reply => reply.claimed)).toHaveLength(1);
    expect(await claimMyAchievementAnnouncementAction(grant)).toEqual({ ok: true, claimed: false });
    expect(await claimMyAchievementAnnouncementAction(special)).toEqual({ ok: true, claimed: false });
    const [seen] = await sql`select count(*)::int as n from achievement_unlock_seen where profile_id=${owner}`;
    expect(seen?.n).toBe(1);
    const [grants] = await sql`select count(*)::int as n from achievement_grants where profile_id=${owner}`;
    expect(grants?.n).toBe(2);
  } finally {
    await sql`delete from profiles where id in (${owner}, ${outsider})`;
    await sql`delete from auth.users where id in (${owner}, ${outsider})`;
    await closeDb();
    vi.unstubAllEnvs();
  }
});
