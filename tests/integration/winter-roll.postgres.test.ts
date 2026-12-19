import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { db, closeDb } from '@/lib/db';
import { submitRollAction } from '@/lib/actions/game';
import { choosePromotionRewardAction } from '@/lib/actions/promotion-rewards';
import { loadSeasonSnapshot } from '@/lib/repo/season';

const login = vi.hoisted(() => ({ profileId: '' }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
  getViewer: async () => ({ profileId: login.profileId, nickname: 'Winter tester', role: 'player' }),
}));

const connection = process.env.WINTER_CAPITAL_TEST_DB;

test.skipIf(!connection)('regular rolls open Chapter II for both players and preserve overflow at 160', async () => {
  const target = new URL(connection!);
  expect(target.hostname).toBe('127.0.0.1');
  expect(target.pathname.startsWith('/footballrace_regression')).toBe(true);
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('ACHIEVEMENTS_ENABLED', 'true');
  vi.stubEnv('WINTER_PROMOTIONS_ENABLED', 'true');
  vi.stubEnv('WINTER_TACTICAL_INVENTORY_ENABLED', 'true');
  const sql = db();
  const season = randomUUID();
  const day = randomUUID();
  const first = randomUUID();
  const second = randomUUID();

  try {
    await sql.begin(async (tx) => {
      await tx`insert into auth.users (id) values (${first}), (${second})`;
      await tx`
        insert into profiles (id, nickname) values
          (${first}, ${'WC-A-' + first.slice(0, 8)}), (${second}, ${'WC-B-' + second.slice(0, 8)})
      `;
      await tx`
        insert into seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
        values (${season}, ${season}, 'Winter regular roll test', date '9999-01-01', date '9999-01-02', 1, 'large-season-v1', 'active')
      `;
      await tx`
        insert into matchdays (id, season_id, game_date, opens_at, closes_at)
        values (${day}, ${season}, current_date, now() - interval '1 hour', now() + interval '1 hour')
      `;
      await tx`
        insert into season_players (season_id, profile_id, position) values
           (${season}, ${first}, 79), (${season}, ${second}, 79)
      `;
      await tx`
        insert into active_effects (season_id, profile_id, code, charges)
        values (${season}, ${first}, 'shieldki', 2)
      `;
      await tx`
        insert into dice (season_id, profile_id, tier, sides, source) values
          (${season}, ${first}, 'wood', 2, 'admin'), (${season}, ${first}, 'wood', 2, 'admin'),
          (${season}, ${first}, 'gold', 6, 'admin'), (${season}, ${first}, 'gold', 6, 'admin'),
          (${season}, ${second}, 'wood', 2, 'admin'), (${season}, ${second}, 'wood', 2, 'admin'),
          (${season}, ${second}, 'wood', 2, 'admin')
      `;
    });

    login.profileId = first;
    const before = await loadSeasonSnapshot();
    expect(before.season.id).toBe(season);
    expect(before.season.routeVersion).toBe('large-season-v1');
    expect(before.winterBoard).toBeUndefined();

    const random = vi.spyOn(Math, 'random').mockReturnValue(0);
    const roll = () => submitRollAction({ matchdayId: day, tier: 'wood' });
    expect(await roll()).toMatchObject({ ok: true, roll: { from: 79, to: 80 } });
    expect((await loadSeasonSnapshot()).winterBoard).toBeUndefined();
    expect(await submitRollAction({ matchdayId: day, tier: 'wood', idempotencyKey: 'not-a-uuid' }))
      .toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    const firstCrossingKey = randomUUID();
    const cross = () => submitRollAction({ matchdayId: day, tier: 'wood', idempotencyKey: firstCrossingKey });
    // The duplicate represents a retry after the first response was lost or delayed.
    const crossingResults = await Promise.all([cross(), cross()]);
    expect(crossingResults).toEqual(expect.arrayContaining([
      expect.objectContaining({ ok: true, roll: expect.objectContaining({ from: 80, to: 81 }) }),
      { ok: true },
    ]));
    expect(await cross()).toEqual({ ok: true });
    const [crossingCount] = await sql`select count(*)::int as n from rolls where idempotency_key = ${firstCrossingKey}`;
    expect(crossingCount?.n).toBe(1);
    const [consumed] = await sql`select count(*)::int as n from dice where season_id = ${season} and profile_id = ${first} and consumed_at is not null`;
    expect(consumed?.n).toBe(2); // 79→80 + 80→81; no invalid request or duplicate consumed a die.
    await sql`
      insert into season_tactical_items (season_id, profile_id, slot, item, copy) values
        (${season}, ${first}, 1, 'shield', 1), (${season}, ${first}, 2, 'shield', 2),
        (${season}, ${first}, 3, 'cleanse', 1), (${season}, ${first}, 4, 'trip', 1),
        (${season}, ${first}, 5, 'second-chance', 1), (${season}, ${second}, 1, 'trip', 1)
    `;
    await expect(sql`
      insert into season_tactical_items values (${season}, ${first}, 6, 'trip', 2)
    `).rejects.toMatchObject({ code: '23514' });
    await expect(sql`
      insert into season_tactical_items values (${season}, ${second}, 2, 'trip', 1)
    `).rejects.toMatchObject({ code: '23505' });
    await expect(sql.begin(async (tx) => {
      await tx`set local role anon`;
      await tx`select item from season_tactical_items where season_id = ${season}`;
    })).rejects.toMatchObject({ code: '42501' });
    await expect(sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`delete from season_tactical_items where season_id = ${season}`;
    })).rejects.toMatchObject({ code: '42501' });

    const [moveProgress] = await sql`
      select progress::int as progress from achievement_user_state
      where profile_id = ${first} and achievement_id = 'traveler'
    `;
    expect(moveProgress?.progress).toBe(2);

    const firstView = await loadSeasonSnapshot();
    expect(firstView.winterBoard?.cells).toHaveLength(80);
    expect(firstView.myPromotionOffers).toEqual([
      { seasonId: season, chapter: 2, division: 'professional', dice: { gold: 1 } },
    ]);
    expect(firstView.winterBoard?.cells.filter(({ mechanicCode }) => mechanicCode === 'secret')).toHaveLength(8);
    expect(firstView.players.find((p) => p.isMe)).toMatchObject({ position: 81, finishedAt: null, effects: [{ code: 'shieldki', charges: 2 }] });

    login.profileId = second;
    const secondView = await loadSeasonSnapshot();
    expect(secondView.players.find((p) => p.isMe)?.position).toBe(79);
    expect(secondView.winterBoard).toEqual(firstView.winterBoard);
    expect(secondView.tacticalInventories).toEqual({
      [first]: ['shield', 'shield', 'cleanse', 'trip', 'second-chance'],
      [second]: ['trip'],
    });
    expect(firstView.tacticalInventories).toEqual(secondView.tacticalInventories);
    expect(secondView.myPromotionOffers).toEqual([]);
    const claim = () => choosePromotionRewardAction({ seasonId: season, chapter: 2, reward: 'racer_pack' });
    expect(await claim()).toMatchObject({ ok: false, code: 'NOT_FOUND' });
    expect(await roll()).toMatchObject({ ok: true, roll: { from: 79, to: 80 } });
    expect(await roll()).toMatchObject({ ok: true, roll: { from: 80, to: 81 } });

    login.profileId = first;
    await sql`update season_players set position = 159 where season_id = ${season} and profile_id = ${first}`;
    random.mockReturnValue(0.99);
    const key = randomUUID();
    const boundaryRoll = () => submitRollAction({ matchdayId: day, tier: 'gold', idempotencyKey: key });
    expect(await boundaryRoll()).toMatchObject({ ok: true, roll: { from: 159, value: 6, to: 160 } });
    expect(await boundaryRoll()).toEqual({ ok: true });
    expect(await submitRollAction({ matchdayId: day, tier: 'gold' })).toMatchObject({ ok: false, code: 'CHAPTER_NOT_OPEN' });

    const [hold] = await sql`select profile_id, next_chapter, retained_steps from season_route_holds where season_id = ${season}`;
    expect(hold).toEqual({ profile_id: first, next_chapter: 3, retained_steps: 5 });
    const [available] = await sql`select count(*)::int as dice from dice where season_id = ${season} and profile_id = ${first} and consumed_at is null`;
    expect(available?.dice).toBe(1);
    login.profileId = second;
    await sql`update season_players set position = 136 where season_id = ${season} and profile_id = ${second}`;
    random.mockReturnValue(0);
    expect(await roll()).toMatchObject({ ok: true, roll: { from: 136, to: 141 } });
    const [hunt] = await sql`select mechanic_code, cell_idx from cell_events where season_id = ${season} and profile_id = ${second} and mechanic_code = '51'`;
    expect(hunt).toEqual({ mechanic_code: '51', cell_idx: 137 });

    expect(await choosePromotionRewardAction({ seasonId: season, chapter: 2, reward: 'mystery_case' }))
      .toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    const claims = await Promise.all([claim(), claim()]);
    expect(claims).toEqual(expect.arrayContaining([
      { ok: true, alreadyClaimed: false }, { ok: true, alreadyClaimed: true },
    ]));
    expect((await loadSeasonSnapshot()).myPromotionOffers).toEqual([]);
    expect(await claim()).toEqual({ ok: true, alreadyClaimed: true });
    const granted = await sql`select tier, sides from dice where season_id = ${season} and profile_id = ${second} and source = 'event'`;
    expect(granted).toEqual([{ tier: 'gold', sides: 6 }]);
    const storedClaims = await sql`select reward, rules_version from season_promotion_claims where season_id = ${season}`;
    expect(storedClaims).toEqual([{ reward: 'racer_pack', rules_version: 'winter-promotion-v1' }]);

    await sql.begin(async (tx) => {
      await tx`set local role authenticated`;
      await tx`select set_config('request.jwt.claim.sub', ${first}, true)`;
      expect(await tx`select reward from season_promotion_claims where season_id = ${season}`).toEqual([]);
    });
    const oldestGold = randomUUID();
    const newerGold = randomUUID();
    const silver = randomUUID();
    await sql`
      insert into dice (id, season_id, profile_id, tier, sides, source, granted_at) values
        (${oldestGold}, ${season}, ${second}, 'gold', 6, 'admin', now() - interval '2 days'),
        (${newerGold}, ${season}, ${second}, 'gold', 6, 'admin', now() - interval '1 day'),
        (${silver}, ${season}, ${second}, 'silver', 4, 'admin', now() - interval '3 days')
    `;
    await sql`update season_players set position = 109 where season_id = ${season} and profile_id = ${second}`;
    await sql`insert into dice (season_id, profile_id, tier, sides, source) values (${season}, ${second}, 'wood', 2, 'admin')`;
    const taxKey = randomUUID();
    const taxedRoll = () => submitRollAction({ matchdayId: day, tier: 'wood', idempotencyKey: taxKey });
    expect(await taxedRoll()).toMatchObject({ ok: true, roll: { from: 109, to: 110 } });
    expect(await taxedRoll()).toEqual({ ok: true });
    const [tax] = await sql`select mechanic_code, cell_idx from cell_events where season_id = ${season} and profile_id = ${second} and mechanic_code = '54'`;
    expect(tax).toEqual({ mechanic_code: '54', cell_idx: 110 });
    const unspent = await sql`
      select id, tier, sides, source from dice
       where season_id = ${season} and profile_id = ${second} and consumed_at is null
    `;
    expect(unspent).toEqual(expect.arrayContaining([
      { id: oldestGold, tier: 'silver', sides: 4, source: 'admin' },
      { id: newerGold, tier: 'gold', sides: 6, source: 'admin' },
      { id: silver, tier: 'silver', sides: 4, source: 'admin' },
    ]));
    expect((await loadSeasonSnapshot()).myPromotionOffers).toEqual([]);

    const protectedWood = randomUUID();
    await sql`update season_players set position = 125 where season_id = ${season} and profile_id = ${second}`;
    await sql`update dice set consumed_at = now() where season_id = ${season} and profile_id = ${second} and consumed_at is null`;
    await sql`
      insert into dice (id, season_id, profile_id, tier, sides, source, granted_at) values
        (gen_random_uuid(), ${season}, ${second}, 'wood', 2, 'admin', now() - interval '1 hour'),
        (${protectedWood}, ${season}, ${second}, 'wood', 2, 'admin', now())
    `;
    expect(await roll()).toMatchObject({ ok: true, roll: { from: 125, to: 126 } });
    const remaining = await sql`select id, tier, sides from dice where season_id = ${season} and profile_id = ${second} and consumed_at is null`;
    expect(remaining).toEqual([{ id: protectedWood, tier: 'wood', sides: 2 }]);
    const [noTax] = await sql`select kind from activity_log where season_id = ${season} and profile_id = ${second} and message like 'Налог на роскошь:%нет кубика%'`;
    expect(noTax).toEqual({ kind: 'neutral' });

    const entries = await sql`select profile_id from season_chapter_entries where season_id = ${season} and chapter = 2`;
    expect(entries.map(({ profile_id }) => profile_id).sort()).toEqual([first, second].sort());

    // «Проклятая бутса»: движение уже было частью правила. Сводка и
    // строка истории должны получать ту же конечную клетку, что и игрок.
    await sql`update season_players set is_active = false where season_id = ${season} and profile_id = ${first}`;
    await sql`insert into active_effects (season_id, profile_id, code, charges)
      values (${season}, ${second}, 'cursed_boot', 1)`;
    const cursedKey = randomUUID();
    const curseRoll = () => submitRollAction({ matchdayId: day, tier: 'wood', idempotencyKey: cursedKey });
    expect(await curseRoll()).toMatchObject({ ok: true, roll: { from: 126, to: 127, eventText: expect.stringContaining('+1 клетка') } });
    expect(await curseRoll()).toEqual({ ok: true });
    const [curseRow] = await sql`select to_position from rolls where idempotency_key = ${cursedKey}`;
    const [cursePlayer] = await sql`select position from season_players where season_id = ${season} and profile_id = ${second}`;
    expect(curseRow?.to_position).toBe(127);
    expect(cursePlayer?.position).toBe(127);
  } finally {
    vi.restoreAllMocks();
    try {
      await sql.begin(async (tx) => {
        await tx`delete from cell_events where season_id = ${season}`;
        await tx`delete from rolls where season_id = ${season}`;
        await tx`delete from seasons where id = ${season}`;
        await tx`delete from auth.users where id in (${first}, ${second})`;
      });
    } finally {
      await closeDb();
      vi.unstubAllEnvs();
    }
  }
});
