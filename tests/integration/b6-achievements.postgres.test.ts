import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { db, closeDb } from '@/lib/db';
import { recordB6PerformanceAchievementsSafe, type B6ConfirmedSlotEvent } from '@/lib/achievements/b6-performance';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

function slot(overrides: Partial<B6ConfirmedSlotEvent> = {}): B6ConfirmedSlotEvent {
  return {
    profileId: overrides.profileId ?? randomUUID(),
    seasonId: overrides.seasonId ?? null,
    matchId: overrides.matchId ?? randomUUID(),
    matchdayId: overrides.matchdayId ?? null,
    slotId: overrides.slotId ?? randomUUID(),
    slot: overrides.slot ?? 'GK',
    multiplier: overrides.multiplier ?? 1.0,
    matchAt: overrides.matchAt ?? '2026-10-01T12:00:00Z',
    finalizedAt: overrides.finalizedAt ?? '2026-10-02T09:00:00Z',
    sourceEventKey: overrides.sourceEventKey ?? randomUUID(),
  };
}

test.skipIf(!connection)('B6 achievements: idempotent, no-retroactive, no grant before boundary, no double award on repeat/correction', async () => {
  const target = new URL(connection!);
  expect(target.hostname).toBe('127.0.0.1');
  expect(target.pathname.startsWith('/footballrace_regression')).toBe(true);

  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('ACHIEVEMENTS_ENABLED', 'true');
  vi.stubEnv('BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED', 'true');

  const sql = db();
  const profileId = randomUUID();
  const seasonId = randomUUID();

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${profileId}) on conflict do nothing`;
      await tx`insert into profiles (id, nickname) values (${profileId}, ${'B6-' + profileId.slice(0, 8)}) on conflict (id) do nothing`;
      await tx`
        insert into seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
        values (${seasonId}, ${seasonId}, 'B6 achievements test', date '9999-01-01', date '9999-01-02', 1, 'large-season-v1', 'active')
      `;
    });

    const boundary = '2026-10-01T00:00:00Z';
    const events: B6ConfirmedSlotEvent[] = [
      slot({ profileId, seasonId, matchId: 'm1', slot: 'GK', slotId: 's1', multiplier: 1.5, matchAt: '2026-10-01T12:00:00Z', finalizedAt: '2026-10-02T09:00:00Z', sourceEventKey: 'ev:m1:GK:s1' }),
      slot({ profileId, seasonId, matchId: 'm1', slot: 'OF1', slotId: 's2', multiplier: 1.0, matchAt: '2026-10-01T12:00:00Z', finalizedAt: '2026-10-02T09:00:00Z', sourceEventKey: 'ev:m1:OF1:s2' }),
      slot({ profileId, seasonId, matchId: 'm1', slot: 'OF2', slotId: 's3', multiplier: 2.0, matchAt: '2026-10-01T12:00:00Z', finalizedAt: '2026-10-02T09:00:00Z', sourceEventKey: 'ev:m1:OF2:s3' }),
    ];

    const first = await recordB6PerformanceAchievementsSafe({ profileId, seasonId, events, activationBoundaryIso: boundary, sql });
    expect(first.recorded).toBe(true);
    expect(first.progress?.x15PlusSlots).toBe(2);
    expect(first.progress?.x2Slots).toBe(1);
    expect(first.progress?.teamBalanceMatches).toBe(1);
    expect(first.grantedCount).toBeGreaterThan(0);

    const grants1 = await sql<{ n: number }[]>`select count(*)::int as n from achievement_grants where profile_id = ${profileId} and achievement_id in ('form_spark','match_of_life','hot_hand_manager','precise_choice','team_balance')`;
    const n1 = grants1[0]?.n ?? 0;
    expect(n1).toBeGreaterThan(0);

    // Repeat same confirmed events => no new grants (idempotent)
    const second = await recordB6PerformanceAchievementsSafe({ profileId, seasonId, events, activationBoundaryIso: boundary, sql });
    expect(second.recorded).toBe(true);
    const grants2 = await sql<{ n: number }[]>`select count(*)::int as n from achievement_grants where profile_id = ${profileId} and achievement_id in ('form_spark','match_of_life','hot_hand_manager','precise_choice','team_balance')`;
    expect(grants2[0]?.n ?? 0).toBe(n1);

    // Correction: same source keys but corrected final multipliers (x2 downgraded to x1) => progress recomputed, no duplicate grants
    const corrected = events.map((e) => e.sourceEventKey === 'ev:m1:OF2:s3' ? { ...e, multiplier: 1.0 } : e);
    const third = await recordB6PerformanceAchievementsSafe({ profileId, seasonId, events: corrected, activationBoundaryIso: boundary, sql });
    expect(third.recorded).toBe(true);
    expect(third.progress?.x2Slots).toBe(0);
    expect(third.progress?.x15PlusSlots).toBe(1);
    const grants3 = await sql<{ n: number }[]>`select count(*)::int as n from achievement_grants where profile_id = ${profileId} and achievement_id in ('form_spark','match_of_life','hot_hand_manager','precise_choice','team_balance')`;
    expect(grants3[0]?.n ?? 0).toBe(n1); // no duplicates

    // No-retroactive / no activation without boundary
    const profile2 = randomUUID();
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${profile2}) on conflict do nothing`;
      await tx`insert into profiles (id, nickname) values (${profile2}, ${'B6R-' + profile2.slice(0, 8)}) on conflict (id) do nothing`;
    });
    const beforeBoundary = [slot({ profileId: profile2, seasonId, matchId: 'm-old', slot: 'GK', slotId: 'so', multiplier: 2.0, matchAt: '2026-09-01T12:00:00Z', finalizedAt: '2026-09-02T09:00:00Z', sourceEventKey: 'old' })];
    const retro = await recordB6PerformanceAchievementsSafe({ profileId: profile2, seasonId, events: beforeBoundary, activationBoundaryIso: boundary, sql });
    expect(retro.recorded).toBe(false);
    expect(retro.reason).toBe('no_confirmed_events_after_boundary');
    const grantsRetro = await sql<{ n: number }[]>`select count(*)::int as n from achievement_grants where profile_id = ${profile2}`;
    expect(grantsRetro[0]?.n ?? 0).toBe(0);

    // Disabled flag => no record
    vi.stubEnv('BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED', 'false');
    const disabled = await recordB6PerformanceAchievementsSafe({ profileId, seasonId, events, activationBoundaryIso: boundary, sql });
    expect(disabled.recorded).toBe(false);
    expect(disabled.reason).toBe('bonus2_performance_achievements_disabled');
  } finally {
    await closeDb();
  }
});
