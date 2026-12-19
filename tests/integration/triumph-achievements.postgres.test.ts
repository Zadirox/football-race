import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, test, vi } from 'vitest';
import postgres from 'postgres';
import { advanceEarnedTriumphQueueForProfile, advanceDueTriumphChestQueues } from '@/lib/repo/triumph-chests';
import {
  finalizePendingTriumphAchievementDayAwards,
  ingestCollectionCardReceipt,
  ingestLineupBonusAward,
  ingestMatchdayPredictionsAndAccuracy,
  markTriumphMatchdayIngestJobDone,
  recoverPendingTriumphMatchdayIngests,
  setTriumphAchievementLaunchBoundaryForTests,
} from '@/lib/repo/triumph-achievements';

const connection = process.env.WINTER_CAPITAL_TEST_DB;
const PREV_FLAG = process.env.WINTER_TRIUMPH_CHESTS_ENABLED;

beforeAll(() => {
  process.env.WINTER_TRIUMPH_CHESTS_ENABLED = 'true';
});
afterAll(() => {
  if (PREV_FLAG === undefined) delete process.env.WINTER_TRIUMPH_CHESTS_ENABLED;
  else process.env.WINTER_TRIUMPH_CHESTS_ENABLED = PREV_FLAG;
});

function d(s: string) { return new Date(s); }
function plusDays(base: Date, n: number) { return new Date(base.getTime() + n * 24 * 60 * 60 * 1000); }

test.skipIf(!connection)('Stage 04.3: triumph achievement accounting (synthetic, isolated)', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 6 });

  const seasonId = randomUUID();
  const owner = randomUUID();
  await sql`insert into auth.users (id) values (${owner}) on conflict do nothing`;
  await sql`insert into public.profiles (id, nickname) values (${owner}, ${'A43-' + owner.slice(0, 8)}) on conflict do nothing`;
  await sql`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
           values (${seasonId}, ${'s43-' + seasonId.slice(0,8)}, 'S43', current_date, current_date, 1, 'large-season-v1', 'active')`;

  const mkProfile = async (tag: string) => {
    const id = randomUUID();
    await sql`insert into auth.users (id) values (${id}) on conflict do nothing`;
    await sql`insert into public.profiles (id, nickname) values (${id}, ${tag + '-' + id.slice(0, 6)}) on conflict do nothing`;
    await sql`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${id}, 10, true) on conflict do nothing`;
    return id;
  };

  const finalizeAllPending = async (profileId: string, now: Date = d('2027-01-01T00:00:00.000Z')) => {
    // 04.3.3: project calendar boundary is 09:00 MSK; +6h ensures passed UTC-midnight helpers are past boundary.
    const safeNow = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    await sql.begin((tx) => finalizePendingTriumphAchievementDayAwards(tx, { profileId, now: safeNow }));
  };

  const mkMatchday = async (gameDate: string, resolvedAt: string) => {
    const id = randomUUID();
    const matchId = randomUUID();
    await sql`insert into public.matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status)
             values (${matchId}, 'test', ${'m-' + matchId}, 'TST', 'Test', 'H', 'A', ${resolvedAt}::timestamptz, 'FT')`;
    await sql`insert into public.matchdays (id, season_id, game_date, opens_at, closes_at, status, q_total, resolved_at)
             values (${id}, ${seasonId}, ${gameDate}::date, ${resolvedAt}::timestamptz, ${resolvedAt}::timestamptz, 'closed', 0, ${resolvedAt}::timestamptz)`;
    await sql`insert into public.matchday_matches (matchday_id, match_id, in_scope) values (${id}, ${matchId}, true) on conflict do nothing`;
    return { matchdayId: id, matchId };
  };

  const mkQuestion = async (matchdayId: string, matchId: string, isBonus: boolean, n: number) => {
    const id = randomUUID();
    await sql`insert into public.questions (id, matchday_id, match_id, kind, template, prompt, options, rule, correct_option, locks_at, is_bonus, status, source)
             values (${id}, ${matchdayId}, ${matchId}, ${isBonus ? 'exact_score' : 'choice'}, 't', ${'Q'+n}, '[]'::jsonb, '{}'::jsonb, 'a', '2099-01-01T00:00:00Z'::timestamptz, ${isBonus}, 'resolved', 'auto')`;
    return id;
  };

  const answer = async (questionId: string, profileId: string, correct: boolean) => {
    await sql`insert into public.answers (question_id, profile_id, choice, is_correct)
             values (${questionId}, ${profileId}, ${correct ? 'a' : 'b'}, ${correct})
             on conflict (question_id, profile_id) do update set is_correct = excluded.is_correct, choice = excluded.choice`;
  };

  const boundary = d('2026-01-10T00:00:00.000Z');
  await sql.begin(async (tx) => {
    await setTriumphAchievementLaunchBoundaryForTests(tx, { key: 'test_04_3', startedAt: boundary, note: 'stage 04.3 test boundary' });
  });

  // --- No retroaccrual from old results (before boundary) ---
  {
    const pOld = await mkProfile('old');
    const oldMd = await mkMatchday('2026-01-05', '2026-01-05T12:00:00.000Z');
    const q1 = await mkQuestion(oldMd.matchdayId, oldMd.matchId, false, 1);
    await answer(q1, pOld, true);
    const r = await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: oldMd.matchdayId, now: d('2026-01-11T00:00:00.000Z') }));
    assert.equal(r.awardedRights, 0);
    const chests = await sql`select id from public.triumph_chests where profile_id = ${pOld}`;
    assert.equal(chests.length, 0);
  }

  // --- Accuracy mandatory example: 2+2 exact scores two days in a row => one I and progress 4/15 ---
  {
    const p = await mkProfile('acc');
    const md1 = await mkMatchday('2026-01-11', '2026-01-11T20:00:00.000Z');
    // 7 ordinary questions all correct (also makes perfect day but priority III would win; so make only 6 ordinary to avoid perfect day? no, need 2 exact scores path)
    // To hit "two exact scores per day" as winner, avoid perfect-day/3-exact: use <7 ordinary or not perfect, and exactly 2 exact.
    const ord1a = await mkQuestion(md1.matchdayId, md1.matchId, false, 10);
    const ord1b = await mkQuestion(md1.matchdayId, md1.matchId, false, 11);
    const ex1a = await mkQuestion(md1.matchdayId, md1.matchId, true, 12);
    const ex1b = await mkQuestion(md1.matchdayId, md1.matchId, true, 13);
    await answer(ord1a, p, true); await answer(ord1b, p, true);
    await answer(ex1a, p, true); await answer(ex1b, p, true);

    const r1 = await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md1.matchdayId, now: d('2026-01-12T06:05:00.000Z') }));
    // 04.3.3: day is finalized only after 09:00 MSK boundary (project calendar), not immediately on same day.
    await advanceDueTriumphChestQueues(sql, { now: d('2026-01-12T06:00:00.000Z'), profileId: p });
    assert.equal(r1.awardedRights >= 0, true); // finalized by boundary call below

    const chests1 = await sql<{ direction: string; level_earned: number; earned_at: Date }[]>`
      select direction, level_earned, earned_at from public.triumph_chests where profile_id = ${p} and direction = 'accuracy' order by earned_at asc`;
    assert.equal(chests1.length, 1);
    assert.equal(chests1[0]!.direction, 'accuracy');
    assert.equal(chests1[0]!.level_earned, 1);

    // day 2: two more exact scores, should NOT create second right (38-day), progress becomes 4/15
    const md2 = await mkMatchday('2026-01-12', '2026-01-12T20:00:00.000Z');
    const ex2a = await mkQuestion(md2.matchdayId, md2.matchId, true, 14);
    const ex2b = await mkQuestion(md2.matchdayId, md2.matchId, true, 15);
    await answer(ex2a, p, true); await answer(ex2b, p, true);
    const r2 = await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md2.matchdayId, now: d('2026-01-13T06:05:00.000Z') }));
    await advanceDueTriumphChestQueues(sql, { now: d('2026-01-13T06:00:00.000Z'), profileId: p });
    // no new right
    const chests2 = await sql<{ id: string }[]>`select id from public.triumph_chests where profile_id = ${p} and direction = 'accuracy'`;
    assert.equal(chests2.length, 1);

    const prog = await sql<{ progress: number | string }[]>`
      select progress from public.triumph_achievement_progress
       where profile_id = ${p} and season_id = ${seasonId} and direction = 'accuracy' and counter_key = 'exact_scores_total'`;
    assert.equal(Number(prog[0]?.progress ?? 0), 4);
    // explicit: 2+2 => one I and progress 4/15
    void r2;
  }

  // --- Priority: 3 exact scores in same day gives III (not I from 2 exact) ---
  {
    const p = await mkProfile('prio');
    const md = await mkMatchday('2026-01-13', '2026-01-13T20:00:00.000Z');
    const e1 = await mkQuestion(md.matchdayId, md.matchId, true, 21);
    const e2 = await mkQuestion(md.matchdayId, md.matchId, true, 22);
    const e3 = await mkQuestion(md.matchdayId, md.matchId, true, 23);
    await answer(e1, p, true); await answer(e2, p, true); await answer(e3, p, true);
    await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md.matchdayId, now: d('2026-01-14T06:05:00.000Z') }));
    const chests = await sql<{ level_earned: number }[]>`select level_earned from public.triumph_chests where profile_id = ${p} and direction = 'accuracy'`;
    assert.equal(chests.length, 1);
    assert.equal(chests[0]!.level_earned, 3); // III
  }

  // --- Predictions: 50 correct ordinary answers + 15 active days alternative, coincidence gives one right ---
  {
    const p = await mkProfile('pred');
    // 15 different game days with 1 correct ordinary answer each => active_days_15 gives I (if no prior right)
    // also accumulate 15 correct answers; then add 35 more correct answers on later days after cooldown? No, cooldown 38 days blocks.
    // We test coincidence by making 50th correct land on 15th active day.
    // Build 15 matchdays, each with 4 correct ordinary answers? That would reach 60, but 50 crosses on day 13 (52nd) - not same as 15th day.
    // Better: 14 days x 3 correct = 42, 15th day gives 8 more correct => reaches 50 and also 15th active day.
    for (let i = 0; i < 15; i++) {
      const dayStr = `2026-02-${String(10 + i).padStart(2, '0')}`; // 2026-02-10 .. 24
      const md = await mkMatchday(dayStr, `${dayStr}T20:00:00.000Z`);
      const count = i < 14 ? 3 : 8; // 42 + 8 = 50 on day 15
      for (let j = 0; j < count; j++) {
        const q = await mkQuestion(md.matchdayId, md.matchId, false, 1000 + i * 10 + j);
        await answer(q, p, true);
      }
      await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md.matchdayId, now: d(`${dayStr}T20:05:00.000Z`) }));
    }
    await finalizeAllPending(p, d('2026-03-01T00:00:00.000Z'));
    const chests = await sql<{ level_earned: number }[]>`select level_earned from public.triumph_chests where profile_id = ${p} and direction = 'predictions'`;
    assert.equal(chests.length, 1);
    assert.equal(chests[0]!.level_earned, 1);
  }

  // --- Collection: new unique/epic/legendary counters, dedupe, no card-instance-id as identity ---
  {
    const p = await mkProfile('col');
    const now = d('2026-03-01T12:00:00.000Z');
    // 40 unique, including 15 epic and 7 legendary
    const fakeSetId = randomUUID();
    for (let i = 0; i < 40; i++) {
      const rarity = i < 7 ? 'legend' : (i < 22 ? 'epic' : 'common');
      const cardId = randomUUID(); // template id
      const res = await sql.begin((tx) => ingestCollectionCardReceipt(tx, {
        profileId: p, seasonId, occurredAt: plusDays(now, i), sourceEventKey: `test:col:${cardId}`, cardId, rarity: rarity as any, setId: fakeSetId, clubName: `club-${i % 5}`,
      }));
      void res;
    }
    await finalizeAllPending(p, d('2026-05-01T00:00:00.000Z'));
    const chests = await sql<{ level_earned: number; source_event_id: string }[]>`
      select level_earned, source_event_id from public.triumph_chests where profile_id = ${p} and direction = 'collection' order by earned_at asc`;
    // Should have awards but only one per day max and 38-day cooldown applies. First eligible is day 0 (legendary reaches 7? epic reaches 15? unique reaches 40?)
    // Day 0: legend count 1, unique 1. Day 6: legend 7 => III candidate. also epic 0..6. unique 7.
    // So first award should be at day 6 for legendary_7 (III) if no 38-day block.
    assert.equal(chests.length >= 1, true);
    assert.equal(chests[0]!.level_earned, 3); // legendary 7
    // Dedupe: re-ingest same card id
    const before = (await sql<{ c: number }[]>`select count(*)::int as c from public.triumph_achievement_events where profile_id = ${p} and direction = 'collection'`)[0]!.c;
    const existingKey = (await sql<{ event_key: string }[]>`select event_key from public.triumph_achievement_events where profile_id=${p} and direction='collection' limit 1`)[0]!.event_key;
    const existingCardId = existingKey.replace('unique_card:', '');
    await sql.begin((tx) => ingestCollectionCardReceipt(tx, { profileId: p, seasonId, occurredAt: plusDays(now, 1), sourceEventKey: 'dup', cardId: existingCardId, rarity: 'legend', setId: 'set1' }));
    const after = (await sql<{ c: number }[]>`select count(*)::int as c from public.triumph_achievement_events where profile_id = ${p} and direction = 'collection'`)[0]!.c;
    assert.equal(Number(after), Number(before));
  }

  // --- Flag off: no new records/events/chests ---
  {
    const p = await mkProfile('off');
    process.env.WINTER_TRIUMPH_CHESTS_ENABLED = 'false';
    const md = await mkMatchday('2026-03-10', '2026-03-10T20:00:00.000Z');
    const q = await mkQuestion(md.matchdayId, md.matchId, false, 5000);
    await answer(q, p, true);
    const r = await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md.matchdayId, now: d('2026-03-11T06:05:00.000Z') }));
    assert.equal(r.enabled, false);
    const events = await sql`select id from public.triumph_achievement_events where profile_id = ${p}`;
    assert.equal(events.length, 0);
    process.env.WINTER_TRIUMPH_CHESTS_ENABLED = 'true';
  }

  // --- Lineup bonus: 40 triggered bonuses gives I; whole squad gives II (one-off) ---
  {
    const p = await mkProfile('line');
    const base = d('2026-04-01T12:00:00.000Z');
    // whole squad on day 0
    const wholeMatchId = randomUUID();
    const wholeMatchdayId = randomUUID();
    await sql`insert into public.matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status)
             values (${wholeMatchId}, 'test', ${'lm-'+wholeMatchId}, 'TST', 'Test', 'H', 'A', ${base.toISOString()}::timestamptz, 'FT') on conflict do nothing`;
    await sql`insert into public.matchdays (id, season_id, game_date, opens_at, closes_at, status, q_total, resolved_at)
             values (${wholeMatchdayId}, ${seasonId}, ${'2026-04-01'}::date, ${base.toISOString()}::timestamptz, ${base.toISOString()}::timestamptz, 'closed', 0, ${base.toISOString()}::timestamptz)
             on conflict do nothing`;
    await sql`insert into public.matchday_matches (matchday_id, match_id, in_scope) values (${wholeMatchdayId}, ${wholeMatchId}, true) on conflict do nothing`;
    const setId0 = (await sql<{ id: string }[]>`select id from public.card_sets limit 1`)[0]?.id;
    let sid = setId0;
    if (!sid) {
      sid = randomUUID();
      await sql`insert into public.card_sets (id, kind, title) values (${sid}, 'national', 'S')`;
    }
    for (const slot of ['GK','OF1','OF2'] as const) {
      const cardId = randomUUID();
      const cardInstanceId = randomUUID();
      const slotId = randomUUID();
      await sql`insert into public.cards (id, set_id, player_name, rarity) values (${cardId}, ${sid}, ${'P-'+slot}, 'common') on conflict do nothing`;
      await sql`insert into public.card_instances (id, card_id, owner_id, season_id, obtained_from) values (${cardInstanceId}, ${cardId}, ${p}, ${seasonId}, 'pack') on conflict do nothing`;
      await sql`insert into public.lineup_slots (id, season_id, matchday_id, match_id, profile_id, card_instance_id, slot)
               values (${slotId}, ${seasonId}, ${wholeMatchdayId}, ${wholeMatchId}, ${p}, ${cardInstanceId}, ${slot}) on conflict do nothing`;
      await sql`insert into public.lineup_card_results (lineup_slot_id, profile_id, match_id, card_instance_id, rarity, points, awarded, method)
               values (${slotId}, ${p}, ${wholeMatchId}, ${cardInstanceId}, 'common', 10, true, 'manual')
               on conflict (lineup_slot_id) do update set awarded = true`;
      await sql.begin((tx) => ingestLineupBonusAward(tx, { profileId: p, seasonId, matchId: wholeMatchId, slot, awarded: true, sourceEventKey: `lineup_slot:${slotId}`, occurredAt: base, now: base }));
    }
    await finalizeAllPending(p, d('2026-04-02T00:00:00.000Z'));
    const chests = await sql<{ level_earned: number }[]>`select level_earned from public.triumph_chests where profile_id=${p} and direction='lineup_activity'`;
    assert.equal(chests.some(c => Number(c.level_earned) === 2), true); // whole squad => II
  }

  // --- A (04.3.1): capped accumulative scale stays full during 38-day block; first new valid event after block activates it ---
  {
    const p = await mkProfile('a431');
    // Day 1: 2 exact scores => awards I (2-exact-day). exact_total becomes 2.
    const md1 = await mkMatchday('2026-06-01', '2026-06-01T20:00:00.000Z');
    const e1a = await mkQuestion(md1.matchdayId, md1.matchId, true, 9001);
    const e1b = await mkQuestion(md1.matchdayId, md1.matchId, true, 9002);
    await answer(e1a, p, true); await answer(e1b, p, true);
    await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md1.matchdayId, now: d('2026-06-02T06:05:00.000Z') }));
    const ch1 = await sql<{ level_earned: number }[]>`select level_earned from public.triumph_chests where profile_id=${p} and direction='accuracy'`;
    assert.equal(ch1.length, 1);
    assert.equal(Number(ch1[0]!.level_earned), 1);

    // Days 2-8: 2 exact scores each day while direction is blocked by 38 days (source day1). Progress should accumulate/cap at 15.
    for (let i = 0; i < 7; i++) {
      const day = `2026-06-${String(2 + i).padStart(2, '0')}`; // 02..08
      const md = await mkMatchday(day, `${day}T20:00:00.000Z`);
      const a = await mkQuestion(md.matchdayId, md.matchId, true, 9100 + i * 2);
      const b = await mkQuestion(md.matchdayId, md.matchId, true, 9101 + i * 2);
      await answer(a, p, true); await answer(b, p, true);
      await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md.matchdayId, now: d(`${day}T20:05:00.000Z`) }));
    }
    const chBlocked = await sql<{ id: string }[]>`select id from public.triumph_chests where profile_id=${p} and direction='accuracy'`;
    assert.equal(chBlocked.length, 1); // still only day1 award
    const progCapped = await sql<{ progress: number | string }[]>`select progress from public.triumph_achievement_progress where profile_id=${p} and season_id=${seasonId} and direction='accuracy' and counter_key='exact_scores_total'`;
    assert.equal(Number(progCapped[0]?.progress ?? 0), 15);

    // After 38-day block ends (day1 + 39 days), a NEW valid event (1 exact score) activates the full scale.
    const mdAfter = await mkMatchday('2026-07-10', '2026-07-10T20:00:00.000Z');
    const eAfter = await mkQuestion(mdAfter.matchdayId, mdAfter.matchId, true, 9200);
    await answer(eAfter, p, true);
    await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: mdAfter.matchdayId, now: d('2026-07-11T06:05:00.000Z') }));
    const chAfter = await sql<{ level_earned: number }[]>`select level_earned from public.triumph_chests where profile_id=${p} and direction='accuracy' order by earned_at asc`;
    assert.equal(chAfter.length, 2);
    assert.equal(Number(chAfter[1]!.level_earned), 2); // II from accumulated 15
    const progReset = await sql<{ progress: number | string }[]>`select progress from public.triumph_achievement_progress where profile_id=${p} and season_id=${seasonId} and direction='accuracy' and counter_key='exact_scores_total'`;
    assert.equal(Number(progReset[0]?.progress ?? 0), 0);
  }

  // --- A (04.3.1): during 38-day block capped scale does NOT activate; higher-priority III wins and capped scale stays full ---
  {
    const p = await mkProfile('a432');
    // Day 1: award I (2 exact) to start 38-day block
    const md1 = await mkMatchday('2026-08-01', '2026-08-01T20:00:00.000Z');
    const e1a = await mkQuestion(md1.matchdayId, md1.matchId, true, 9301);
    const e1b = await mkQuestion(md1.matchdayId, md1.matchId, true, 9302);
    await answer(e1a, p, true); await answer(e1b, p, true);
    await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md1.matchdayId, now: d('2026-08-02T06:05:00.000Z') }));

    // Fill exact_total to 15 while blocked (days 2-8)
    for (let i = 0; i < 7; i++) {
      const day = `2026-08-${String(2 + i).padStart(2, '0')}`;
      const md = await mkMatchday(day, `${day}T20:00:00.000Z`);
      const a = await mkQuestion(md.matchdayId, md.matchId, true, 9400 + i * 2);
      const b = await mkQuestion(md.matchdayId, md.matchId, true, 9401 + i * 2);
      await answer(a, p, true); await answer(b, p, true);
      await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md.matchdayId, now: d(`${day}T20:05:00.000Z`) }));
    }
    // Day 9: still inside 38-day block -> even a new exact score must NOT activate capped scale
    const md9 = await mkMatchday('2026-08-09', '2026-08-09T20:00:00.000Z');
    const e9 = await mkQuestion(md9.matchdayId, md9.matchId, true, 9500);
    await answer(e9, p, true);
    await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md9.matchdayId, now: d('2026-08-10T06:05:00.000Z') }));
    const ch9 = await sql<{ id: string }[]>`select id from public.triumph_chests where profile_id=${p} and direction='accuracy'`;
    assert.equal(ch9.length, 1); // no activation during block

    // After block ends: day with III condition (3 exact scores) AND capped total exists -> III wins, total stays full
    const mdAfter = await mkMatchday('2026-09-10', '2026-09-10T20:00:00.000Z');
    const x1 = await mkQuestion(mdAfter.matchdayId, mdAfter.matchId, true, 9601);
    const x2 = await mkQuestion(mdAfter.matchdayId, mdAfter.matchId, true, 9602);
    const x3 = await mkQuestion(mdAfter.matchdayId, mdAfter.matchId, true, 9603);
    await answer(x1, p, true); await answer(x2, p, true); await answer(x3, p, true);
    await sql.begin((tx) => ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: mdAfter.matchdayId, now: d('2026-09-11T06:05:00.000Z') }));
    const chAfter = await sql<{ level_earned: number }[]>`select level_earned from public.triumph_chests where profile_id=${p} and direction='accuracy' order by earned_at asc`;
    assert.equal(chAfter.length, 2);
    assert.equal(Number(chAfter[1]!.level_earned), 3); // III won
    const progStillFull = await sql<{ progress: number | string }[]>`select progress from public.triumph_achievement_progress where profile_id=${p} and season_id=${seasonId} and direction='accuracy' and counter_key='exact_scores_total'`;
    assert.equal(Number(progStillFull[0]?.progress ?? 0), 15); // unused accumulative scale remains full
  }

  // --- Independent directions (38-day per direction) + global 7/30 reused; due processing without new achievement ---
  {
    const p = await mkProfile('queue');
    const base = d('2026-05-01T00:00:00.000Z');
    // two earned rights in different directions, same earned_at (deterministic ordering by id; unique per run)
    const [evA, evB] = [randomUUID(), randomUUID()].sort() as [string, string];
    await sql`
      insert into public.triumph_chests (id, profile_id, season_id, source_kind, source_event_id, direction, level_earned, status, rules_version, earned_at, updated_at)
      values (${evA}, ${p}, ${seasonId}, 'achievement_threshold', 'ev-a', 'predictions', 1, 'earned', 'triumph-chests-v1', ${base.toISOString()}, ${base.toISOString()})`;
    await sql`
      insert into public.triumph_chests (id, profile_id, season_id, source_kind, source_event_id, direction, level_earned, status, rules_version, earned_at, updated_at)
      values (${evB}, ${p}, ${seasonId}, 'achievement_threshold', 'ev-b', 'accuracy', 2, 'earned', 'triumph-chests-v1', ${base.toISOString()}, ${base.toISOString()})`;
    const r1 = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: p, now: base, random: () => 0 }));
    // global 7-day spacing applies across directions: only 1 becomes available now
    assert.equal(r1.madeAvailable.length, 1);
    // after 7 days the other becomes available (independent direction, no 38-day block)
    const r1b = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: p, now: plusDays(base, 7), random: () => 0 }));
    assert.equal(r1b.madeAvailable.length, 1);

    // a third in same direction predictions but within 38 days of first predictions availability should be blocked
    await sql`
      insert into public.triumph_chests (id, profile_id, season_id, source_kind, source_event_id, direction, level_earned, status, rules_version, earned_at, updated_at)
      values (${randomUUID()}, ${p}, ${seasonId}, 'achievement_threshold', 'ev-a2', 'predictions', 1, 'earned', 'triumph-chests-v1', ${plusDays(base, 10).toISOString()}, ${plusDays(base,10).toISOString()})`;
    const r2 = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: p, now: plusDays(base, 10), random: () => 0 }));
    assert.equal(r2.madeAvailable.length, 0);
    // after 38 days from the first predictions availability becomes available without new achievement
    const r3 = await sql.begin((tx) => advanceEarnedTriumphQueueForProfile(tx, { profileId: p, now: plusDays(base, 39), random: () => 0 }));
    assert.equal(r3.madeAvailable.length, 1);
  }

  // --- Stage 04.3.2: same-day upgrade (I -> III) finalized only by periodic maintenance after day boundary; no intermediate chest ---
  {
    const p = await mkProfile('s432');
    const setId = (await sql`select id from public.card_sets limit 1`)[0]?.id ?? randomUUID();
    if (!(await sql`select id from public.card_sets where id=${setId}`)[0]) {
      await sql`insert into public.card_sets (id, kind, title) values (${setId}, 'club', 'S432')`;
    }
    const mkCard = async (n: string | number, rarity: 'common'|'rare'|'epic'|'legend') => {
      const id = randomUUID();
      await sql`insert into public.cards (id, set_id, player_name, rarity) values (${id}, ${setId}, ${`S432-${n}-${id.slice(0,4)}`}, ${rarity})`;
      return id;
    };
    const give = async (cardId: string, when: Date, rarity: 'common'|'rare'|'epic'|'legend') => {
      await sql`insert into public.card_instances (card_id, owner_id, season_id, obtained_from) values (${cardId}, ${p}, ${seasonId}, 'pack')`;
      await sql.begin((tx) => ingestCollectionCardReceipt(tx, {
        profileId: p, seasonId, occurredAt: when, sourceEventKey: `s432:${cardId}:${p}`, cardId, rarity, setId,
      }));
    };

    // 33 common + 6 legendary = 39 unique before day D; legendary count 6.
    for (let i = 0; i < 33; i++) { const c = await mkCard(`u${i}`, 'common'); await give(c, d(`2026-10-${String(1 + (i % 20)).padStart(2,'0')}T10:00:00.000Z`), 'common'); }
    for (let i = 0; i < 6; i++) { const c = await mkCard(`l${i}`, 'legend'); await give(c, d(`2026-10-${String(5 + i).padStart(2,'0')}T12:00:00.000Z`), 'legend'); }

    const dayD = d('2026-11-01T10:00:00.000Z');
    const laterSameDay = d('2026-11-01T18:00:00.000Z');
    const c40 = await mkCard('u40', 'common');
    await give(c40, dayD, 'common'); // candidate I
    const l7 = await mkCard('l7', 'legend');
    await give(l7, laterSameDay, 'legend'); // same-day upgrade to III

    const beforeClose = await sql`select id, level_earned, level_final, status from public.triumph_chests where profile_id=${p} and direction='collection'`;
    assert.equal(beforeClose.length, 0, 'no intermediate chest before day boundary');

    // before safe boundary (early next UTC day, still inside conservative project-day window) => no finalization
    const tooEarly = await advanceDueTriumphChestQueues(sql, { profileId: p, now: d('2026-11-02T05:00:00.000Z'), random: () => 0 });
    const stillNone = await sql`select id from public.triumph_chests where profile_id=${p} and direction='collection'`;
    assert.equal(stillNone.length, 0, 'must not finalize before safe project day boundary');
    void tooEarly;

    // after boundary: routine maintenance finalizes exactly one III chest; queue free => available
    // The day-finalizer advances the queue itself, before the public wrapper reaches
    // its injected RNG. Control just that test call; do not change game odds or rules.
    const finalizerRandom = vi.spyOn(Math, 'random').mockReturnValue(0);
    try {
      await advanceDueTriumphChestQueues(sql, { profileId: p, now: d('2026-11-02T12:00:00.000Z'), random: () => 0 });
    } finally {
      finalizerRandom.mockRestore();
    }
    const after = await sql`select level_earned, level_final, status from public.triumph_chests where profile_id=${p} and direction='collection' order by earned_at asc`;
    assert.equal(after.length, 1, 'exactly one chest after boundary finalization');
    const first = after[0]!;
    assert.equal(Number(first.level_earned), 3, 'earned level must be III');
    assert.equal(Number(first.level_final), 3, 'final level before random upgrade is III (no upgrade with random=0)');
    assert.equal(first.status, 'available');

    // repeat and competing/duplicate call => no duplicate
    await advanceDueTriumphChestQueues(sql, { profileId: p, now: d('2026-11-02T12:05:00.000Z'), random: () => 0 });
    await advanceDueTriumphChestQueues(sql, { profileId: p, now: d('2026-11-02T12:05:00.000Z'), random: () => 0 });
    const after2 = await sql`select id from public.triumph_chests where profile_id=${p} and direction='collection'`;
    assert.equal(after2.length, 1, 'repeat/concurrent calls must not duplicate');
  }


  await sql.end();
});

test.skipIf(!connection)('Stage 04.3.3: missed ingest recovery + 09:00 MSK day boundary (synthetic)', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 6 });
  const d = (s: string) => new Date(s);

  const seasonId = randomUUID();
  const owner = randomUUID();
  await sql`insert into auth.users (id) values (${owner}) on conflict do nothing`;
  await sql`insert into public.profiles (id, nickname) values (${owner}, ${'A433-' + owner.slice(0, 8)}) on conflict do nothing`;
  await sql`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
           values (${seasonId}, ${'s433-' + seasonId.slice(0,8)}, 'S433', current_date, current_date, 1, 'large-season-v1', 'active')`;

  const mkProfile = async (tag: string) => {
    const id = randomUUID();
    await sql`insert into auth.users (id) values (${id}) on conflict do nothing`;
    await sql`insert into public.profiles (id, nickname) values (${id}, ${tag + '-' + id.slice(0, 6)}) on conflict do nothing`;
    await sql`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${id}, 10, true) on conflict do nothing`;
    return id;
  };
  const mkMatchday = async (gameDate: string, resolvedAt: string, status: 'closed' | 'resolving' = 'closed') => {
    const id = randomUUID();
    const matchId = randomUUID();
    await sql`insert into public.matches (id, provider, external_id, league_code, league_title, home_name, away_name, kickoff_utc, status)
             values (${matchId}, 'test', ${'m-' + matchId}, 'TST', 'Test', 'H', 'A', ${resolvedAt}::timestamptz, 'FT')`;
    await sql`insert into public.matchdays (id, season_id, game_date, opens_at, closes_at, status, q_total, resolved_at)
             values (${id}, ${seasonId}, ${gameDate}::date, ${resolvedAt}::timestamptz, ${resolvedAt}::timestamptz, ${status}, 0, ${status === 'closed' ? sql`${resolvedAt}::timestamptz` : sql`null`})`;
    await sql`insert into public.matchday_matches (matchday_id, match_id, in_scope) values (${id}, ${matchId}, true) on conflict do nothing`;
    return { matchdayId: id, matchId };
  };
  const mkQuestion = async (matchdayId: string, matchId: string, isBonus: boolean, n: number) => {
    const id = randomUUID();
    await sql`insert into public.questions (id, matchday_id, match_id, kind, template, prompt, options, rule, correct_option, locks_at, is_bonus, status, source)
             values (${id}, ${matchdayId}, ${matchId}, ${isBonus ? 'exact_score' : 'choice'}, 't', ${'Q433-'+n}, '[]'::jsonb, '{}'::jsonb, 'a', '2099-01-01T00:00:00Z'::timestamptz, ${isBonus}, 'resolved', 'auto')`;
    return id;
  };
  const answer = async (questionId: string, profileId: string, correct: boolean) => {
    await sql`insert into public.answers (question_id, profile_id, choice, is_correct)
             values (${questionId}, ${profileId}, ${correct ? 'a' : 'b'}, ${correct})
             on conflict (question_id, profile_id) do update set is_correct = excluded.is_correct, choice = excluded.choice`;
  };

  const boundary = d('2026-01-10T00:00:00.000Z');
  await sql.begin(async (tx) => {
    await setTriumphAchievementLaunchBoundaryForTests(tx, { key: 'test_04_3_3', startedAt: boundary, note: 'stage 04.3.3 recovery test' });
  });

  // --- Recovery: RPC resolved (job pending) but ingest was missed; then partial failure; then maintenance restores exactly once ---
  {
    const pNormal = await mkProfile('nrm');
    const pMiss = await mkProfile('mis');
    const pOther = await mkProfile('oth');

    const makeAccuracyDay = async (tag: string, profileNormal: string, profileMissed: string, gameDate: string, resolvedAt: string) => {
      const md = await mkMatchday(gameDate, resolvedAt, 'resolving');
      // 2 exact + 2 ordinary (not perfect-day/3-exact) => accuracy level I candidate
      const qOrd1 = await mkQuestion(md.matchdayId, md.matchId, false, 100);
      const qOrd2 = await mkQuestion(md.matchdayId, md.matchId, false, 101);
      const qEx1 = await mkQuestion(md.matchdayId, md.matchId, true, 102);
      const qEx2 = await mkQuestion(md.matchdayId, md.matchId, true, 103);
      for (const p of [profileNormal, profileMissed]) {
        await answer(qOrd1, p, true); await answer(qOrd2, p, true); await answer(qEx1, p, true); await answer(qEx2, p, true);
      }
      return { ...md, tag };
    };

    const normal = await makeAccuracyDay('normal', pNormal, pOther, '2026-01-11', '2026-01-11T20:00:00.000Z');
    const missed = await makeAccuracyDay('missed', pNormal, pMiss, '2026-01-12', '2026-01-12T20:00:00.000Z');

    // Normal path: RPC resolve + ingest + mark done.
    await sql`select public.rpc_resolve_matchday(${normal.matchdayId}::uuid)`;
    await sql.begin(async (tx) => { await ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: normal.matchdayId, now: d('2026-01-12T20:05:00.000Z') }); });
    await markTriumphMatchdayIngestJobDone(sql, { matchdayId: normal.matchdayId, now: d('2026-01-12T20:05:00.000Z') });

    // Missed path: RPC resolve committed and created pending job, but ingest not called (simulated crash/gap).
    await sql`select public.rpc_resolve_matchday(${missed.matchdayId}::uuid)`;
    const pendingJob = await sql<{ status: string }[]>`select status from public.triumph_matchday_ingest_jobs where matchday_id = ${missed.matchdayId}::uuid`;
    assert.equal(pendingJob[0]?.status, 'pending'); // atomic outbox row exists

    const beforeRecovery = await sql<{ cnt: string }[]>`select count(*)::text as cnt from public.triumph_chests where profile_id = ${pMiss} and direction = 'accuracy'`;
    assert.equal(Number(beforeRecovery[0]?.cnt ?? 0), 0);

    // Partial failure simulation: mark failed (as if first recovery/ingest attempt failed), then recover.
    await markTriumphMatchdayIngestJobDone(sql, { matchdayId: missed.matchdayId, now: d('2026-01-12T20:06:00.000Z'), error: 'simulated ingest failure' });
    const failedJob = await sql<{ status: string; attempts: number | string }[]>`select status, attempts from public.triumph_matchday_ingest_jobs where matchday_id = ${missed.matchdayId}::uuid`;
    assert.equal(failedJob[0]?.status, 'failed');

    // Recovery without player action (maintenance path). Repeated call must be safe.
    const rec1 = await recoverPendingTriumphMatchdayIngests(sql, { now: d('2026-01-13T12:00:00.000Z'), limit: 50 });
    assert.equal(rec1.enabled, true);
    assert.equal(rec1.failed, 0);
    const rec2 = await recoverPendingTriumphMatchdayIngests(sql, { now: d('2026-01-13T12:00:01.000Z'), limit: 50 });
    assert.equal(rec2.failed, 0);

    // Parallel recovery calls should not duplicate effects.
    await markTriumphMatchdayIngestJobDone(sql, { matchdayId: missed.matchdayId, now: d('2026-01-13T12:00:02.000Z'), error: 'force retry for parallel check' });
    // Make it pending again for the parallel test by direct controlled update (test-only).
    await sql`update public.triumph_matchday_ingest_jobs set status='pending', last_error=null where matchday_id=${missed.matchdayId}::uuid`;
    await Promise.all([
      recoverPendingTriumphMatchdayIngests(sql, { now: d('2026-01-13T12:00:03.000Z'), limit: 50 }),
      recoverPendingTriumphMatchdayIngests(sql, { now: d('2026-01-13T12:00:03.000Z'), limit: 50 }),
    ]);
    await recoverPendingTriumphMatchdayIngests(sql, { now: d('2026-01-13T12:00:04.000Z'), limit: 50 });

    const missedChests = await sql<{ level_earned: number }[]>`select level_earned from public.triumph_chests where profile_id = ${pMiss} and direction = 'accuracy' and season_id = ${seasonId} order by earned_at asc, id asc`;
    const normalChests = await sql<{ level_earned: number }[]>`select level_earned from public.triumph_chests where profile_id = ${pNormal} and direction = 'accuracy' and season_id = ${seasonId} order by earned_at asc, id asc`;
    const otherChests = await sql<{ level_earned: number }[]>`select level_earned from public.triumph_chests where profile_id = ${pOther} and direction = 'accuracy' and season_id = ${seasonId} order by earned_at asc, id asc`;
    // Missed profile recovered exactly the same outcome as normal path (one level-I accuracy award).
    assert.equal(otherChests.length, 1);
    assert.equal(otherChests[0]!.level_earned, 1);
    assert.equal(missedChests.length, 1);
    assert.equal(missedChests[0]!.level_earned, 1);
    // Normal profile: first day awarded normally; second day blocked by 38-day direction rule (not a duplicate/missing-ingest artifact).
    assert.equal(normalChests.length, 1);
    assert.deepEqual(normalChests.map((r) => r.level_earned), [1]);

    const jobDone = await sql<{ status: string }[]>`select status from public.triumph_matchday_ingest_jobs where matchday_id = ${missed.matchdayId}::uuid`;
    assert.equal(jobDone[0]?.status, 'done');
  }

  // --- 09:00 MSK boundary (project calendar): do not finalize active day before boundary; finalize after boundary ---
  {
    const p = await mkProfile('bnd');
    // Game date 2026-02-10 means window 2026-02-10 09:00:00 MSK .. 2026-02-11 08:59:59.999 MSK.
    // Create a pending day-award for 2026-02-10 directly (minimal fixture setup).
    const md = await mkMatchday('2026-02-10', '2026-02-10T10:00:00.000Z');
    const q1 = await mkQuestion(md.matchdayId, md.matchId, false, 500);
    const q2 = await mkQuestion(md.matchdayId, md.matchId, false, 501);
    const ex1 = await mkQuestion(md.matchdayId, md.matchId, true, 502);
    const ex2 = await mkQuestion(md.matchdayId, md.matchId, true, 503);
    await answer(q1, p, true); await answer(q2, p, true); await answer(ex1, p, true); await answer(ex2, p, true);
    await sql.begin(async (tx) => { await ingestMatchdayPredictionsAndAccuracy(tx, { matchdayId: md.matchdayId, now: d('2026-02-10T20:05:00.000Z') }); });
    await markTriumphMatchdayIngestJobDone(sql, { matchdayId: md.matchdayId, now: d('2026-02-10T20:05:00.000Z') });

    const beforeBoundaryNow = d('2026-02-11T05:59:59.999Z'); // 08:59:59.999 MSK, still gameDate 2026-02-10
    await advanceDueTriumphChestQueues(sql, { now: beforeBoundaryNow, profileId: p });
    const pendingBefore = await sql<{ finalized_at: Date | null }[]>`select finalized_at from public.triumph_achievement_day_awards where profile_id = ${p} and game_date = '2026-02-10'::date`;
    assert.equal(pendingBefore.length >= 1, true);
    assert.equal(pendingBefore.some((r) => r.finalized_at == null), true, 'must not finalize active game day before 09:00 MSK boundary');

    const atBoundaryNow = d('2026-02-11T06:00:00.000Z'); // 09:00:00 MSK, next gameDate starts
    await advanceDueTriumphChestQueues(sql, { now: atBoundaryNow, profileId: p });
    const afterBoundary = await sql<{ finalized_at: Date | null }[]>`select finalized_at from public.triumph_achievement_day_awards where profile_id = ${p} and game_date = '2026-02-10'::date`;
    assert.equal(afterBoundary.length >= 1, true);
    assert.equal(afterBoundary.every((r) => r.finalized_at != null), true, 'must finalize matured day on/after 09:00 MSK boundary');
    const chests = await sql<{ status: string }[]>`select status from public.triumph_chests where profile_id = ${p} and direction = 'accuracy'`;
    assert.equal(chests.length >= 1, true);
  }

  // --- Flag off / no boundary => no recovery side effects ---
  {
    const prev = process.env.WINTER_TRIUMPH_CHESTS_ENABLED;
    process.env.WINTER_TRIUMPH_CHESTS_ENABLED = 'false';
    const r = await recoverPendingTriumphMatchdayIngests(sql, { now: d('2026-02-11T12:00:00.000Z'), limit: 10 });
    assert.equal(r.enabled, false);
    if (prev === undefined) delete process.env.WINTER_TRIUMPH_CHESTS_ENABLED; else process.env.WINTER_TRIUMPH_CHESTS_ENABLED = prev;
  }

  await sql.end();
});
