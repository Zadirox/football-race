import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test, vi } from 'vitest';
import postgres from 'postgres';
import {
  recordNewYearVisit,
  getNewYearCampaignSnapshot,
  awardNewYearFoundation,
  ensureSantaMandatoryBonusApplied,
  getHolidayWeekStartBlockReason,
  recordNewYearStepsProgress,
  claimHolidayNotice,
  ingestNewYearMatchdayExactScores,
  recordTaskEvent,
} from '@/lib/repo/new-year-2027';
import { creditVerifiedTrialWin } from '@/lib/repo/winter-trial-progress';
import { openTriumphChest, listOwnTriumphChests, getOwnTriumphChestResult, listTriumphChestFamilyOptions, selectTriumphChestFamily } from '@/lib/repo/triumph-chests';
import { moveAndResolve, lockPlayer, playerState } from '@/lib/repo/game-tx';
import { WINTER_ORDINARY_COSMETIC_CATALOG } from '@/lib/game/winter-cosmetic-catalog';

const connection = process.env.WINTER_CAPITAL_TEST_DB;

async function seedBase(sql: any, opts: { profileId: string; seasonId: string; authUserId?: string }) {
  const userId = opts.authUserId ?? opts.profileId;
  await sql`insert into auth.users (id) values (${userId}) on conflict do nothing`;
  await sql`insert into public.profiles (id, nickname) values (${opts.profileId}, ${'NY-' + opts.profileId.slice(0, 8)}) on conflict (id) do nothing`;
  await sql`
    insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
    values (${opts.seasonId}, ${opts.seasonId}, 'NY2027 season', current_date, current_date, 1, 'large-season-v1', 'active')
    on conflict (id) do nothing`;
  await sql`
    insert into public.season_players (season_id, profile_id, position, is_active)
    values (${opts.seasonId}, ${opts.profileId}, 1, true)
    on conflict (season_id, profile_id) do nothing`;
}

test.skipIf(!connection)('NY2027 P2/P3 PostgreSQL checks (isolated)', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);

  const prevFlag = process.env.WINTER_NEW_YEAR_2027_ENABLED;
  process.env.WINTER_NEW_YEAR_2027_ENABLED = 'true';
  const sql = postgres(connection, { max: 6 });
  const seasonId = randomUUID();
  const profileId = randomUUID();
  const nowCurfew = new Date('2027-01-01T00:10:00+03:00');
  const nowHoliday2 = new Date('2027-01-02T12:00:00+03:00');
  const nowHoliday3 = new Date('2027-01-03T12:00:00+03:00');
  const nowHoliday4 = new Date('2027-01-04T12:00:00+03:00');
  const nowHoliday5 = new Date('2027-01-05T12:00:00+03:00');

  try {
    await sql.begin(async (tx) => { await seedBase(tx, { profileId, seasonId }); });
    await sql`insert into public.new_year_campaign_config (campaign_id, enabled) values ('ny2027', true)
      on conflict (campaign_id) do update set enabled = true, updated_at = now()`;

    // P3.1/A1: visit without profile opening (real server repo op) + repeat no duplicate.
    const v1 = await sql.begin((tx) => recordNewYearVisit(tx, { profileId, now: nowCurfew, source: 'app' }));
    assert.equal(v1.recorded, true);
    assert.equal(v1.mskDate, '2027-01-01');
    assert.equal(v1.curfewAwarded, true);
    const v2 = await sql.begin((tx) => recordNewYearVisit(tx, { profileId, now: new Date('2027-01-01T01:00:00+03:00'), source: 'app' }));
    assert.equal(v2.recorded, false);
    assert.equal(v2.curfewAwarded, false);

    const snap1 = await getNewYearCampaignSnapshot(sql, { profileId, now: nowCurfew });
    assert.equal(snap1.foundations.curfew_battle.earned, true);
    assert.equal(snap1.tasks.find((t: any) => t.key === 'visits_5')?.count, 1);
    const [badge] = await sql<{ count: number }[]>`select count(*)::int as count from public.achievement_grants
      where profile_id=${profileId} and achievement_id='new_year_2027_curfew_badge'`;
    assert.equal(badge?.count, 1);

    // visits_5: 4 more distinct Moscow dates => 5/5
    for (const d of [nowHoliday2, nowHoliday3, nowHoliday4, nowHoliday5]) {
      await sql.begin((tx) => recordNewYearVisit(tx, { profileId, now: d, source: 'app' }));
    }
    const snapVisits = await getNewYearCampaignSnapshot(sql, { profileId, now: nowHoliday5 });
    assert.equal(snapVisits.tasks.find((t: any) => t.key === 'visits_5')?.count, 5);
    assert.equal(snapVisits.tasks.find((t: any) => t.key === 'visits_5')?.completed, true);

    // steps_20 hook is wired in moveAndResolve (code/typecheck) but real-fixture not asserted here due fixture complexity.

    // P3.2/A3: when <5 known-available sources, server operation blocks holiday_week start.
    process.env.WINTER_NEW_YEAR_2027_ENABLED = 'false';
    const blockReason = await getHolidayWeekStartBlockReason(sql, nowHoliday5);
    assert.equal(typeof blockReason, 'string');
    const blockedAward = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId, foundation: 'holiday_week', now: nowHoliday5, earnedGameDate: '2027-01-05', details: { completedTasks: 5 } }));
    assert.equal(blockedAward.awarded, false); // blocked by server operation (env off => sources unavailable)
    process.env.WINTER_NEW_YEAR_2027_ENABLED = 'true';
    const noBlock = await getHolidayWeekStartBlockReason(sql, nowHoliday5);
    assert.equal(noBlock, null);

    // P3.3 secret_hunter 8/8 transition and no duplicate on repeat; no retroaward for old 8/8.
    const profile8 = randomUUID();
    await sql.begin(async (tx) => { await seedBase(tx, { profileId: profile8, seasonId }); });
    const trialIds = ['grinch', 'snowman', 'gift', 'fan', 'passenger', 'magic', 'chimneySanta', 'manholeUltra'];
    const insertWon = async (tx: any, pid: string, trialId: string, credit = true) => {
      const attemptId = randomUUID();
      await tx`insert into public.winter_trial_attempts (id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state)
        values (${attemptId}, ${pid}, ${trialId}, 1, ${attemptId}, now(), now(), now() + interval '5 minutes', now(), 'won', '{}'::jsonb)`;
      if (credit) await creditVerifiedTrialWin(tx, pid, attemptId);
      else await tx`insert into public.winter_trial_wins(profile_id,trial_id,attempt_id,won_at) values(${pid},${trialId},${attemptId},now())`;
      return attemptId;
    };
    for (const trialId of trialIds) {
      await sql.begin(async (tx) => { await insertWon(tx, profile8, trialId); });
    }
    const snap8 = await getNewYearCampaignSnapshot(sql, { profileId: profile8, now: nowHoliday5 });
    assert.equal(snap8.foundations.secret_hunter.earned, true);
    await sql.begin(async (tx) => { await insertWon(tx, profile8, 'grinch'); });
    const chestCount8 = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${profile8} and source_kind='santa_gift'`;
    assert.equal(chestCount8[0]?.n, 1);

    // A new 8/8 earns the winter gift independently of NY2027. A repeat must not duplicate it.
    const old8 = randomUUID();
    await sql.begin(async (tx) => { await seedBase(tx, { profileId: old8, seasonId }); });
    process.env.WINTER_NEW_YEAR_2027_ENABLED = 'false';
    for (const trialId of trialIds) {
      await sql.begin(async (tx) => { await insertWon(tx, old8, trialId); });
    }
    process.env.WINTER_NEW_YEAR_2027_ENABLED = 'true';
    // Repeat the same trial after enabling.
    await sql.begin(async (tx) => { await insertWon(tx, old8, 'grinch'); });
    const old8Chests = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${old8} and source_kind='santa_gift'`;
    assert.equal(old8Chests[0]?.n, 1);

    // P2: reverse opening must NOT transfer bonus. First RECEIVED gift (A) owns bonus.
    const pRev = randomUUID();
    await sql.begin(async (tx) => { await seedBase(tx, { profileId: pRev, seasonId }); });
    const chA = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId: pRev, foundation: 'curfew_battle', now: nowCurfew, earnedGameDate: '2027-01-01' }));
    const chB = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId: pRev, foundation: 'holiday_week', now: nowHoliday5, earnedGameDate: '2027-01-05', details: { completedTasks: 5 } }));
    assert.ok(chA.chestId && chB.chestId);
    // Looking at the first chest and trying to select directly must not grant anything.
    const optionsBeforeA = await sql.begin((tx) => listTriumphChestFamilyOptions(tx, { chestId: chA.chestId!, profileId: pRev }));
    assert.equal(optionsBeforeA.publicSantaBonus, null);
    await assert.rejects(() => sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: chA.chestId!, profileId: pRev, family: 'racer_pack', now: nowHoliday5 })), /Сначала откройте подарок Санты/);
    // Open B first (reverse): no bonus on B.
    const openedB = await sql.begin((tx) => openTriumphChest(tx, { chestId: chB.chestId!, profileId: pRev, now: nowHoliday5 }));
    assert.equal(openedB.publicSantaBonus, null);
    const bRow = (await sql<any[]>`select details from public.triumph_chests where id=${chB.chestId!}`)[0];
    const aRowBefore = (await sql<any[]>`select details from public.triumph_chests where id=${chA.chestId!}`)[0];
    assert.equal(typeof bRow.details?.mandatoryCosmeticBonusAppliedAt === 'string', false);
    assert.equal(typeof aRowBefore.details?.mandatoryCosmeticBonusAppliedAt === 'string', false);
    // Open A later: bonus applies to A (first received).
    const openedA = await sql.begin((tx) => openTriumphChest(tx, { chestId: chA.chestId!, profileId: pRev, now: nowHoliday5 }));
    assert.equal(openedA.publicSantaBonus?.level, 2);
    assert.equal(openedA.publicSantaBonus?.guaranteed[0]?.quantity, 1);
    const readA = await getOwnTriumphChestResult(sql, pRev, chA.chestId!);
    assert.deepEqual(readA?.publicSantaBonus, openedA.publicSantaBonus);
    const aRow2 = (await sql<any[]>`select details from public.triumph_chests where id=${chA.chestId!}`)[0];
    const bRow2 = (await sql<any[]>`select details from public.triumph_chests where id=${chB.chestId!}`)[0];
    assert.equal(typeof aRow2.details?.mandatoryCosmeticBonusAppliedAt === 'string', true);
    assert.equal(typeof bRow2.details?.mandatoryCosmeticBonusAppliedAt === 'string', false);
    // Repeat open A: no duplicate.
    await sql.begin((tx) => openTriumphChest(tx, { chestId: chA.chestId!, profileId: pRev, now: nowHoliday5 }));
    const aRow3 = (await sql<any[]>`select details from public.triumph_chests where id=${chA.chestId!}`)[0];
    assert.equal(aRow3.details?.mandatoryCosmeticBonusReceiptId, aRow2.details?.mandatoryCosmeticBonusReceiptId);

    // A2: list/get do not grant bonus (new isolated pair)
    const pList = randomUUID();
    await sql.begin(async (tx) => { await seedBase(tx, { profileId: pList, seasonId }); });
    const chL1 = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId: pList, foundation: 'curfew_battle', now: nowCurfew, earnedGameDate: '2027-01-01' }));
    const chL2 = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId: pList, foundation: 'holiday_week', now: nowHoliday5, earnedGameDate: '2027-01-05', details: { completedTasks: 5 } }));
    assert.ok(chL1.chestId && chL2.chestId);
    await sql.begin((tx) => listOwnTriumphChests(tx, pList));
    await sql.begin((tx) => getOwnTriumphChestResult(tx, pList, chL2.chestId!));
    const l1 = (await sql<any[]>`select details from public.triumph_chests where id=${chL1.chestId!}`)[0];
    const l2 = (await sql<any[]>`select details from public.triumph_chests where id=${chL2.chestId!}`)[0];
    assert.equal(typeof l1.details?.mandatoryCosmeticBonusAppliedAt === 'string', false);
    assert.equal(typeof l2.details?.mandatoryCosmeticBonusAppliedAt === 'string', false);

    // A2: direct selection call cannot bypass binding (selecting B must not grant bonus to B when A is first received)
    await sql.begin((tx) => openTriumphChest(tx, { chestId: chL2.chestId!, profileId: pList, now: nowHoliday5 }));
    // B is pending_choice now; try selecting a family directly (bonus must still not go to B)
    const beforeSelectL2 = (await sql<any[]>`select details from public.triumph_chests where id=${chL2.chestId!}`)[0];
    assert.equal(typeof beforeSelectL2.details?.mandatoryCosmeticBonusAppliedAt === 'string', false);
    await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: chL2.chestId!, profileId: pList, family: 'racer_pack', now: nowHoliday5 }));
    const afterSelectL2 = (await sql<any[]>`select details from public.triumph_chests where id=${chL2.chestId!}`)[0];
    const afterSelectL1 = (await sql<any[]>`select details from public.triumph_chests where id=${chL1.chestId!}`)[0];
    assert.equal(typeof afterSelectL2.details?.mandatoryCosmeticBonusAppliedAt === 'string', false);
    assert.equal(typeof afterSelectL1.details?.mandatoryCosmeticBonusAppliedAt === 'string', false);

    // A2: foreign profile cannot open/select someone else's chest
    const outsider = randomUUID();
    await sql.begin(async (tx) => { await seedBase(tx, { profileId: outsider, seasonId }); });
    await assert.rejects(() => sql.begin((tx) => openTriumphChest(tx, { chestId: chL1.chestId!, profileId: outsider, now: nowHoliday5 })));
    await assert.rejects(() => sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: chL1.chestId!, profileId: outsider, family: 'racer_pack', now: nowHoliday5 })));

    // A2: concurrent opens of two earned santa gifts must not grant bonus twice / break binding.
    const pConc = randomUUID();
    await sql.begin(async (tx) => { await seedBase(tx, { profileId: pConc, seasonId }); });
    const cA = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId: pConc, foundation: 'curfew_battle', now: nowCurfew, earnedGameDate: '2027-01-01' }));
    const cB = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId: pConc, foundation: 'holiday_week', now: nowHoliday5, earnedGameDate: '2027-01-05', details: { completedTasks: 5 } }));
    assert.ok(cA.chestId && cB.chestId);
    await Promise.all([
      sql.begin((tx) => openTriumphChest(tx, { chestId: cA.chestId!, profileId: pConc, now: nowHoliday5 })),
      sql.begin((tx) => openTriumphChest(tx, { chestId: cB.chestId!, profileId: pConc, now: nowHoliday5 })),
    ]).catch(() => undefined); // one may lose race; final state checked below
    // ensure both opened/readable
    await sql.begin((tx) => openTriumphChest(tx, { chestId: cA.chestId!, profileId: pConc, now: nowHoliday5 }));
    await sql.begin((tx) => openTriumphChest(tx, { chestId: cB.chestId!, profileId: pConc, now: nowHoliday5 }));
    const cArow = (await sql<any[]>`select details from public.triumph_chests where id=${cA.chestId!}`)[0];
    const cBrow = (await sql<any[]>`select details from public.triumph_chests where id=${cB.chestId!}`)[0];
    const bonusMarks = [cArow.details?.mandatoryCosmeticBonusAppliedAt, cBrow.details?.mandatoryCosmeticBonusAppliedAt].filter((v: any) => typeof v === 'string');
    assert.equal(bonusMarks.length, 1, 'exactly one chest must carry mandatory bonus after concurrent opens');
    assert.equal(typeof cArow.details?.mandatoryCosmeticBonusAppliedAt, 'string', 'first received chest keeps binding');

    // A4: durable obligation / idempotent recovery after delivery failure (simulated).
    const pRec = randomUUID();
    await sql.begin(async (tx) => { await seedBase(tx, { profileId: pRec, seasonId }); });
    process.env.WINTER_NEW_YEAR_2027_ENABLED = 'false';
    for (const trialId of trialIds) {
      await sql.begin(async (tx) => { await insertWon(tx, pRec, trialId, false); });
    }
    process.env.WINTER_NEW_YEAR_2027_ENABLED = 'true';
    // Simulate persisted obligation from win tx but failed chest delivery.
    await sql`insert into public.new_year_campaign_foundations (campaign_id, profile_id, foundation_key, earned_at, earned_game_date, chest_id, details)
      values ('ny2027', ${pRec}, 'secret_hunter', now(), null, null, '{"source":"winter_trial_win","distinctTrialsWon":8}'::jsonb)
      on conflict (campaign_id, profile_id, foundation_key) do nothing`;
    const before = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${pRec} and source_kind='santa_gift'`;
    assert.equal(before[0]?.n, 0);
    // Recovery call 1 (idempotent delivery)
    const r1 = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId: pRec, foundation: 'secret_hunter', now: nowHoliday5, details: { distinctTrialsWon: 8, source: 'winter_trial_win' }, createObligationIfMissing: false }));
    const after1 = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${pRec} and source_kind='santa_gift'`;
    const row1 = await sql<any[]>`select chest_id from public.new_year_campaign_foundations where campaign_id='ny2027' and profile_id=${pRec} and foundation_key='secret_hunter'`;
    assert.equal(after1[0]?.n, 1, `r1=${JSON.stringify(r1)} row=${JSON.stringify(row1[0])}`);
    assert.equal(r1.awarded, true, `r1=${JSON.stringify(r1)} row=${JSON.stringify(row1[0])}`);
    // Recovery call 2
    const r2 = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId: pRec, foundation: 'secret_hunter', now: nowHoliday5, details: { distinctTrialsWon: 8, source: 'winter_trial_win' }, createObligationIfMissing: false }));
    const after = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${pRec} and source_kind='santa_gift'`;
    assert.equal(after[0]?.n, 1, `r1=${JSON.stringify(r1)} r2=${JSON.stringify(r2)}`);
    const finalChest = await sql<{ chest_id: string | null }[]>`select chest_id from public.new_year_campaign_foundations where campaign_id='ny2027' and profile_id=${pRec} and foundation_key='secret_hunter'`;
    assert.ok(finalChest[0]?.chest_id);

    // A4: historical 8/8 before enablement must not create obligation/award by recovery-only call.
    const oldNo = randomUUID();
    await sql.begin(async (tx) => { await seedBase(tx, { profileId: oldNo, seasonId }); });
    process.env.WINTER_NEW_YEAR_2027_ENABLED = 'false';
    for (const trialId of trialIds) {
      await sql.begin(async (tx) => { await insertWon(tx, oldNo, trialId, false); });
    }
    process.env.WINTER_NEW_YEAR_2027_ENABLED = 'true';
    const noRetro = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId: oldNo, foundation: 'secret_hunter', now: nowHoliday5, details: { distinctTrialsWon: 8, source: 'recovery' }, createObligationIfMissing: false }));
    assert.equal(noRetro.awarded, false);
    const oldNoChests = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${oldNo} and source_kind='santa_gift'`;
    assert.equal(oldNoChests[0]?.n, 0);

    // Disabled flag => no recording
    process.env.WINTER_NEW_YEAR_2027_ENABLED = 'false';
    const pOff = randomUUID();
    await sql.begin(async (tx) => { await seedBase(tx, { profileId: pOff, seasonId }); });
    const vOff = await sql.begin((tx) => recordNewYearVisit(tx, { profileId: pOff, now: nowCurfew, source: 'app' }));
    assert.equal(vOff.recorded, false);

  } finally {
    process.env.WINTER_NEW_YEAR_2027_ENABLED = prevFlag;
    await sql.end({ timeout: 5 });
  }
});

test.skipIf(!connection)('NY2027 A3 holiday_week progression real operations (isolated)', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);

  const prevFlag = process.env.WINTER_NEW_YEAR_2027_ENABLED;
  process.env.WINTER_NEW_YEAR_2027_ENABLED = 'true';
  const sql = postgres(connection, { max: 6 });
  const seasonId = randomUUID();
  const profileId = randomUUID();
  const nowHoliday1 = new Date('2027-01-01T12:00:00+03:00');
  const nowHoliday2 = new Date('2027-01-02T12:00:00+03:00');
  const nowHoliday3 = new Date('2027-01-03T12:00:00+03:00');
  const nowHoliday4 = new Date('2027-01-04T12:00:00+03:00');
  const nowHoliday5 = new Date('2027-01-05T12:00:00+03:00');
  const nowHoliday6 = new Date('2027-01-06T12:00:00+03:00');

  try {
    await sql.begin(async (tx) => { await seedBase(tx, { profileId, seasonId }); });
    await sql`insert into public.new_year_campaign_config (campaign_id, enabled) values ('ny2027', true)
      on conflict (campaign_id) do update set enabled = true, updated_at = now()`;

    // Precondition: 4/6 tasks completed (fixture setup via same event table shape).
    // tasks: predictions_10, exact_2, packs_3, tactics_2 completed; steps_20 and visits_5 not completed.
    const seedTask = async (taskKey: string, n: number, prefix: string) => {
      for (let i = 1; i <= n; i++) {
        await sql`insert into public.new_year_campaign_task_events (campaign_id, profile_id, task_key, event_key, occurred_at, msk_date, payload)
          values ('ny2027', ${profileId}, ${taskKey}, ${`${prefix}:${i}`}, ${nowHoliday1.toISOString()}::timestamptz, '2027-01-01'::date, '{}'::jsonb)
          on conflict do nothing`;
      }
    };
    await seedTask('predictions_10', 10, 'pred');
    await seedTask('exact_2', 2, 'exact');
    await seedTask('packs_3', 3, 'pack');
    await seedTask('tactics_2', 2, 'tactic');

    const snap4 = await getNewYearCampaignSnapshot(sql, { profileId, now: nowHoliday4 });
    assert.equal(snap4.completedTasks, 4);
    assert.equal(snap4.foundations.holiday_week.earned, false);

    // Real operation #1: steps progress (real repo op) crosses 4/6 -> 5/6 => awards holiday_week (0->1).
    const stepRes = await sql.begin((tx) => recordNewYearStepsProgress(tx, {
      profileId,
      eventKey: 'move:test:a3',
      stepsForward: 20,
      occurredAt: nowHoliday5,
      payload: { source: 'test_real_op' },
    }));
    assert.ok(stepRes.total >= 20);
    const snap5 = await getNewYearCampaignSnapshot(sql, { profileId, now: nowHoliday5 });
    assert.equal(snap5.completedTasks, 5);
    assert.equal(snap5.foundations.holiday_week.earned, true);
    const holidayGiftCount = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift' and source_event_id='ny2027:holiday_week'`;
    assert.equal(holidayGiftCount[0]?.n, 1);

    // Real operation #2: visits (real repo op) crosses 5/6 -> 6/6; holiday_week must NOT be awarded again (1->1).
    // Jan 1 visit is also inside curfew window => curfew_battle may be awarded as a separate real visit side effect (allowed).
    for (const d of [nowHoliday1, nowHoliday2, nowHoliday3, nowHoliday4, nowHoliday5]) {
      await sql.begin((tx) => recordNewYearVisit(tx, { profileId, now: d, source: 'app' }));
    }
    const snap6 = await getNewYearCampaignSnapshot(sql, { profileId, now: nowHoliday5 });
    assert.equal(snap6.completedTasks, 6);
    const holidayGiftCountAfter6 = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift' and source_event_id='ny2027:holiday_week'`;
    assert.equal(holidayGiftCountAfter6[0]?.n, 1, 'holiday_week gift must not duplicate on 6/6');
    const totalGifts = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift'`;
    assert.equal(totalGifts[0]?.n, 2); // curfew_battle (real visit in curfew window) + holiday_week
    const curfewGiftCount = await sql<{ n: number }[]>`select count(*)::int as n from public.triumph_chests where profile_id=${profileId} and source_kind='santa_gift' and source_event_id='ny2027:curfew_battle'`;
    assert.equal(curfewGiftCount[0]?.n, 1);

    // Same-day repeat / no-movement preview equivalent: stepsForward=0 gives no progress.
    const beforeNoop = await getNewYearCampaignSnapshot(sql, { profileId, now: nowHoliday5 });
    const noop = await sql.begin((tx) => recordNewYearStepsProgress(tx, {
      profileId,
      eventKey: 'move:test:noop',
      stepsForward: 0,
      occurredAt: nowHoliday5,
      payload: { source: 'preview' },
    }));
    assert.equal(noop.counted, 0);
    const afterNoop = await getNewYearCampaignSnapshot(sql, { profileId, now: nowHoliday5 });
    assert.equal(afterNoop.tasks.find((t: any) => t.key === 'steps_20')?.count, beforeNoop.tasks.find((t: any) => t.key === 'steps_20')?.count);

    // Late/out-of-window step should not count (after holiday window closes).
    const late = await sql.begin((tx) => recordNewYearStepsProgress(tx, {
      profileId,
      eventKey: 'move:test:late',
      stepsForward: 5,
      occurredAt: new Date('2027-01-11T12:00:00+03:00'),
      payload: { source: 'late' },
    }));
    assert.equal(late.counted, 0);

  } finally {
    process.env.WINTER_NEW_YEAR_2027_ENABLED = prevFlag;
    await sql.end({ timeout: 5 });
  }
});


test.skipIf(!connection)('holiday notice and threshold are atomic; late exact scores retain acceptance time', async () => {
  const local = new URL(connection!);
  assert.equal(local.hostname, '127.0.0.1');
  assert.match(local.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection!, { max: 4 });
  const profileId = randomUUID();
  const seasonId = randomUUID();
  const dayId = randomUUID();
  const during = new Date('2027-01-10T23:59:59+03:00');
  const after = new Date('2027-01-11T00:00:00+03:00');
  const start = new Date('2027-01-01T00:00:00+03:00');
  const previous = process.env.WINTER_NEW_YEAR_2027_ENABLED;
  process.env.WINTER_NEW_YEAR_2027_ENABLED = 'true';
  try {
    await sql.begin(tx => seedBase(tx, { profileId, seasonId }));
    await sql`update public.new_year_campaign_config set enabled=true where campaign_id='ny2027'`;
    const claim = (now: Date) => sql.begin(tx => claimHolidayNotice(tx, profileId, now));
    assert.deepEqual(await claim(new Date(+start - 1)), { claimed: false, retryAfterMs: 1 });
    assert.deepEqual(await claim(after), { claimed: false, retryAfterMs: null });
    assert.equal((await Promise.all([claim(start), claim(start)])).filter(result => result.claimed).length, 1);
    assert.equal((await claim(during)).claimed, false);

    for (const [key, count] of [['predictions_10', 10], ['steps_20', 20], ['visits_5', 5], ['packs_3', 2], ['tactics_2', 1]] as const) {
      await sql`insert into public.new_year_campaign_task_events (campaign_id,profile_id,task_key,event_key,occurred_at,msk_date)
        select 'ny2027',${profileId},${key},${key}||n,${start},'2027-01-01' from generate_series(1,${count}::int) n`;
    }
    await Promise.all([
      sql.begin(tx => recordTaskEvent(tx, { profileId, taskKey: 'packs_3', eventKey: 'pack:final', occurredAt: during })),
      sql.begin(tx => recordTaskEvent(tx, { profileId, taskKey: 'tactics_2', eventKey: 'tactic:final', occurredAt: during })),
    ]);
    const middle = await getNewYearCampaignSnapshot(sql, { profileId, now: during });
    assert.equal(middle.completedTasks, 5);
    assert.ok(middle.foundations.holiday_week.earned);

    await sql`insert into matchdays(id,season_id,game_date,opens_at,closes_at,status)
      values(${dayId},${seasonId},'2027-01-10',${start},${after},'closed')`;
    for (const kind of ['exact_score', 'exact_score', 'choice']) {
      const matchId = randomUUID();
      const questionId = randomUUID();
      await sql`insert into matches(id,provider,external_id,league_code,league_title,home_name,away_name,kickoff_utc,status)
        values(${matchId},'mock',${matchId},'TEST','TEST','A','B',${during},'FT')`;
      await sql`insert into questions(id,matchday_id,match_id,kind,prompt,options,locks_at,is_bonus,status)
        values(${questionId},${dayId},${matchId},${kind},'TEST','[]',${after},true,'resolved')`;
      await sql`insert into answers(question_id,profile_id,choice,is_correct,submitted_at)
        values(${questionId},${profileId},'1:0',true,${during})`;
    }
    const resolve = () => sql.begin(tx => ingestNewYearMatchdayExactScores(tx, { matchdayId: dayId, now: after }));
    assert.equal((await resolve()).counted, 2);
    assert.equal((await resolve()).counted, 0);
    const final = await getNewYearCampaignSnapshot(sql, { profileId, now: after });
    assert.equal(final.completedTasks, 6);
    assert.ok('chestId' in final.foundations.holiday_week && 'chestId' in middle.foundations.holiday_week);
    assert.equal(final.foundations.holiday_week.chestId, middle.foundations.holiday_week.chestId);
  } finally {
    if (previous === undefined) delete process.env.WINTER_NEW_YEAR_2027_ENABLED;
    else process.env.WINTER_NEW_YEAR_2027_ENABLED = previous;
    await sql.end();
  }
});

test.skipIf(!connection).each([22, 23, 24])('Santa A owns one bonus with %i/24 cosmetics, even when B is opened first', async (owned) => {
  const local = new URL(connection!);
  assert.equal(local.hostname, '127.0.0.1');
  assert.match(local.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection!, { max: 4 });
  const seasonId = randomUUID();
  const profileId = randomUUID();
  const firstAt = new Date('2027-01-01T00:10:00+03:00');
  const secondAt = new Date('2027-01-05T12:00:00+03:00');
  vi.stubEnv('WINTER_NEW_YEAR_2027_ENABLED', 'true');
  vi.stubEnv('WINTER_COSMETICS_ENABLED', 'true');
  try {
    await sql.begin(async (tx) => {
      await seedBase(tx, { profileId, seasonId });
      // The seasonal award selects the most recent active season by start date.
      // Avoid ties with other integration fixtures sharing this disposable DB.
      await tx`update public.seasons set starts_on='2098-01-01', ends_on='2098-12-31' where id=${seasonId}`;
      for (const { id, slot } of WINTER_ORDINARY_COSMETIC_CATALOG.slice(0, owned)) {
        await tx`
          insert into public.winter_cosmetic_grants (profile_id, item_id, slot, source_kind, source_id)
            values (${profileId}, ${id}, ${slot}, 'test_fixture', ${'santa-matrix:' + profileId})`;
      }
    });
    await sql`insert into public.new_year_campaign_config (campaign_id, enabled) values ('ny2027', true) on conflict (campaign_id) do update set enabled=true`;
    const first = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId, foundation: 'curfew_battle', now: firstAt, earnedGameDate: '2027-01-01' }));
    const second = await sql.begin((tx) => awardNewYearFoundation(tx, { profileId, foundation: 'holiday_week', now: secondAt, earnedGameDate: '2027-01-05', details: { completedTasks: 5 } }));
    assert(first.chestId && second.chestId);
    const a = first.chestId, b = second.chestId;
    const counts = async () => (await sql<{ items: number; gold: number; bonus: number }[]>`
      select
        (select count(*)::int from public.winter_cosmetic_grants where profile_id=${profileId}) as items,
        (select count(*)::int from public.dice where profile_id=${profileId} and season_id=${seasonId} and tier='gold') as gold,
        (select count(*)::int from public.winter_mandatory_cosmetic_bonus_receipts where profile_id=${profileId} and source_kind='santa_gift_bonus') as bonus
    `)[0]!;
    const before = await counts();
    assert.deepEqual(before, { items: owned, gold: 0, bonus: 0 });
    assert.equal((await sql.begin((tx) => openTriumphChest(tx, { chestId: b, profileId, now: secondAt }))).publicSantaBonus, null);
    assert.deepEqual(await counts(), before);

    const opened = await Promise.all([0, 1].map(() => sql.begin((tx) => openTriumphChest(tx, { chestId: a, profileId, now: secondAt }))));
    const badge = opened[0]!.publicSantaBonus;
    assert(badge);
    assert.deepEqual(opened[1]!.publicSantaBonus, badge);
    assert.equal(badge.guaranteed[0]?.quantity, 1);
    const options = await sql.begin((tx) => listTriumphChestFamilyOptions(tx, { chestId: a, profileId }));
    assert.deepEqual(options.publicSantaBonus, badge);
    assert.equal(options.options.find((item) => item.family === 'individuality_set')?.available, owned === 22);
    const [receipt] = await sql<{ outcome_kind: string; cosmetic_item_id: string | null; dice_count: number | null; season_id: string }[]>`
      select outcome_kind, cosmetic_item_id, dice_count, season_id
        from public.winter_mandatory_cosmetic_bonus_receipts
       where profile_id=${profileId} and source_kind='santa_gift_bonus'`;
    assert.equal(receipt?.season_id, seasonId);
    if (owned === 24) {
      assert.equal(receipt?.outcome_kind, 'gold_die');
      assert.equal(receipt?.dice_count, 1);
      assert.equal(receipt?.cosmetic_item_id, null);
      assert.equal(badge.guaranteed[0]?.text, 'Золотой кубик');
    } else {
      assert.equal(receipt?.outcome_kind, 'cosmetic_item');
      assert(WINTER_ORDINARY_COSMETIC_CATALOG.slice(owned).some((item) => item.id === receipt?.cosmetic_item_id));
    }
    const after = await counts();
    assert.deepEqual(after, { items: Math.min(24, owned + 1), gold: owned === 24 ? 1 : 0, bonus: 1 });
    if (owned === 22) {
      const firstChoice = await sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: a, profileId, family: 'individuality_set', now: secondAt }));
      assert.notEqual(firstChoice.receipt?.details.itemId, receipt?.cosmetic_item_id);
    } else {
      await assert.rejects(() => sql.begin((tx) => selectTriumphChestFamily(tx, { chestId: a, profileId, family: 'individuality_set', now: secondAt })));
    }
    const persisted = await getOwnTriumphChestResult(sql, profileId, a);
    assert.deepEqual(persisted?.publicSantaBonus, badge);
    assert.deepEqual(await counts(), { ...after, items: 24 });
    assert.equal((await getOwnTriumphChestResult(sql, profileId, b))?.publicSantaBonus, null);
  } finally {
    vi.unstubAllEnvs();
    try {
      await sql`delete from auth.users where id=${profileId}`;
      await sql`delete from public.seasons where id=${seasonId}`;
    } finally {
      await sql.end({ timeout: 5 });
    }
  }
});
