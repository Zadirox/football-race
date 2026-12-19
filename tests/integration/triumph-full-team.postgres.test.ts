import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, test } from 'vitest';
import postgres from 'postgres';
import {
  finalizePendingTriumphAchievementDayAwards,
  ingestCollectionCardReceipt,
  setTriumphAchievementLaunchBoundaryForTests,
} from '@/lib/repo/triumph-achievements';
import { countFullTeamsForProfile } from '@/lib/repo/full-team';

const connection = process.env.WINTER_CAPITAL_TEST_DB;
const PREV_FLAG = process.env.WINTER_TRIUMPH_CHESTS_ENABLED;

beforeAll(() => { process.env.WINTER_TRIUMPH_CHESTS_ENABLED = 'true'; });
afterAll(() => {
  if (PREV_FLAG === undefined) delete process.env.WINTER_TRIUMPH_CHESTS_ENABLED;
  else process.env.WINTER_TRIUMPH_CHESTS_ENABLED = PREV_FLAG;
});

function d(s: string) { return new Date(s); }
function plusDays(base: Date, n: number) { return new Date(base.getTime() + n * 86400000); }

test.skipIf(!connection)('Stage 04.3.1 B: full team uses achievement criterion (specific team transition)', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 6 });

  const seasonId = randomUUID();
  const owner = randomUUID();
  await sql`insert into auth.users (id) values (${owner}) on conflict do nothing`;
  await sql`insert into public.profiles (id, nickname) values (${owner}, ${'B43-' + owner.slice(0, 8)}) on conflict do nothing`;
  await sql`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
           values (${seasonId}, ${'sb43-' + seasonId.slice(0,8)}, 'SB43', current_date, current_date, 1, 'large-season-v1', 'active')`;

  const mkProfile = async (tag: string) => {
    const id = randomUUID();
    await sql`insert into auth.users (id) values (${id}) on conflict do nothing`;
    await sql`insert into public.profiles (id, nickname) values (${id}, ${tag + '-' + id.slice(0, 6)}) on conflict do nothing`;
    await sql`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${id}, 10, true) on conflict do nothing`;
    return id;
  };

  const boundary = d('2026-10-01T00:00:00.000Z');
  await sql.begin(async (tx) => {
    await setTriumphAchievementLaunchBoundaryForTests(tx, { key: 'test_04_3_1b', startedAt: boundary, note: 'stage 04.3.1 B' });
  });

  const setId = (await sql<{ id: string }[]>`select id from public.card_sets limit 1`)[0]?.id ?? randomUUID();
  if (!(await sql<{ id: string }[]>`select id from public.card_sets where id=${setId}`)[0]) {
    await sql`insert into public.card_sets (id, kind, title) values (${setId}, 'club', 'S')`;
  }

  const mkCard = async (team: string, player: string, role: string, n: number) => {
    const id = randomUUID();
    await sql`insert into public.cards (id, set_id, player_name, club_name, role_group, rarity)
             values (${id}, ${setId}, ${player}, ${team}, ${role}, 'common')`;
    return id;
  };
  const giveCard = async (profileId: string, cardId: string) => {
    await sql`insert into public.card_instances (card_id, owner_id, season_id, obtained_from) values (${cardId}, ${profileId}, ${seasonId}, 'pack')`;
  };
  const receipt = async (profileId: string, cardId: string, when: Date, team: string, player: string, rarity: 'common'|'rare'|'epic'|'legend'='common') => {
    return await sql.begin((tx) => ingestCollectionCardReceipt(tx, {
      profileId, seasonId, occurredAt: when, sourceEventKey: `btest:${cardId}:${profileId}`,
      cardId, rarity, setId, clubName: team, teamName: team, playerName: player,
    }));
  };
  const countTeamAwards = async (profileId: string) =>
    Number((await sql<{ c: number }[]>`select count(*)::int as c from public.triumph_chests where profile_id=${profileId} and direction='collection' and source_event_id like 'collection:collection_full_team_first:%'`)[0]?.c ?? 0);
  const finalizeAllPending = async (profileId: string, now: Date = d('2027-01-01T00:00:00.000Z')) => {
    // 04.3.3: project calendar boundary is 09:00 MSK; +6h ensures passed UTC-midnight helpers are past boundary.
    const safeNow = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    await sql.begin((tx) => finalizePendingTriumphAchievementDayAwards(tx, { profileId, now: safeNow }));
  };

  // Case 1: catalog > 11, 10 -> 11 with all roles => award
  {
    const p = await mkProfile('big');
    const team = `BigTeam-${randomUUID().slice(0,6)}`;
    const roles = ['GK','DEF','DEF','DEF','MID','MID','MID','FWD','FWD','FWD','DEF','MID']; // 12 players, all roles
    const cards: string[] = [];
    for (let i=0;i<12;i++) cards.push(await mkCard(team, `P${i}`, roles[i]!, i));
    // give 10 first (covers all roles? GK,DEF,MID,FWD present in first 10)
    for (let i=0;i<10;i++) { await giveCard(p, cards[i]!); await receipt(p, cards[i]!, plusDays(boundary, i+1), team, `P${i}`); }
    assert.equal(await countTeamAwards(p), 0);
    // 11th gives completion (>=11 and 4 roles) => candidate stored for day 11 (pending until finalized)
    await giveCard(p, cards[10]!); await receipt(p, cards[10]!, plusDays(boundary, 11), team, 'P10');
    await finalizeAllPending(p, plusDays(boundary, 12));
    assert.equal(await countTeamAwards(p), 1);
    // 12th (duplicate progress) does not give new right
    await giveCard(p, cards[11]!); await receipt(p, cards[11]!, plusDays(boundary, 12), team, 'P11');
    await finalizeAllPending(p, plusDays(boundary, 13));
    assert.equal(await countTeamAwards(p), 1);
  }

  // Case 2: 11 cards but missing one role, then 4th role appears later (needs 12th card/player) - no award at 11
  {
    const p = await mkProfile('roles');
    const team = `RoleTeam-${randomUUID().slice(0,6)}`;
    const roles = ['GK','DEF','DEF','DEF','MID','MID','MID','MID','MID','MID','MID','FWD']; // 12 players, but first 11 have no FWD
    const cards: string[] = [];
    for (let i=0;i<12;i++) cards.push(await mkCard(team, `R${i}`, roles[i]!, i));
    for (let i=0;i<11;i++) { await giveCard(p, cards[i]!); await receipt(p, cards[i]!, plusDays(boundary, 20+i), team, `R${i}`); }
    assert.equal(await countTeamAwards(p), 0); // no FWD yet
    await giveCard(p, cards[11]!); await receipt(p, cards[11]!, plusDays(boundary, 31), team, 'R11');
    await finalizeAllPending(p, plusDays(boundary, 32));
    assert.equal(await countTeamAwards(p), 1); // now all 4 roles + >=11
  }

  // Case 3: small team (<11 total) needs all available players and all represented roles
  {
    const p = await mkProfile('small');
    const team = `SmallTeam-${randomUUID().slice(0,6)}`;
    const roles = ['GK','DEF','MID','FWD']; // total 4
    const cards: string[] = [];
    for (let i=0;i<4;i++) cards.push(await mkCard(team, `S${i}`, roles[i]!, i));
    for (let i=0;i<3;i++) { await giveCard(p, cards[i]!); await receipt(p, cards[i]!, plusDays(boundary, 40+i), team, `S${i}`); }
    assert.equal(await countTeamAwards(p), 0);
    await giveCard(p, cards[3]!); await receipt(p, cards[3]!, plusDays(boundary, 43), team, 'S3');
    await finalizeAllPending(p, plusDays(boundary, 44));
    assert.equal(await countTeamAwards(p), 1);
  }

  // Case 4: historically complete team (already complete before start) + duplicate receipt => no award
  {
    const p = await mkProfile('old');
    const team = `OldTeam-${randomUUID().slice(0,6)}`;
    const roles = ['GK','DEF','DEF','DEF','MID','MID','MID','FWD','FWD','FWD','DEF','MID']; // 12
    const cards: string[] = [];
    for (let i=0;i<12;i++) cards.push(await mkCard(team, `O${i}`, roles[i]!, i));
    // Own 11 before boundary (already complete) and one extra after start
    for (let i=0;i<11;i++) await giveCard(p, cards[i]!);
    // Post-start receipt of 12th card: team was already complete (11/12 with 4 roles) => no new right
    await giveCard(p, cards[11]!);
    await receipt(p, cards[11]!, plusDays(boundary, 50), team, 'O11');
    await finalizeAllPending(p, plusDays(boundary, 52));
    assert.equal(await countTeamAwards(p), 0);
    // duplicate/repeat receipt of same card => no new right
    await receipt(p, cards[11]!, plusDays(boundary, 51), team, 'O11');
    await finalizeAllPending(p, plusDays(boundary, 52));
    assert.equal(await countTeamAwards(p), 0);
  }

  await sql.end({ timeout: 5 });
});

test.skipIf(!connection)('Stage 04.3.2: old achievement metric + triumph chest share full-team logic (club+national)', async () => {
  assert(connection);
  const url = new URL(connection);
  assert.equal(url.hostname, '127.0.0.1');
  assert.match(url.pathname, /^\/footballrace_regression/);
  const sql = postgres(connection, { max: 6 });

  const seasonId = randomUUID();
  const owner = randomUUID();
  const profileId = randomUUID();
  await sql`insert into auth.users (id) values (${owner}) on conflict do nothing`;
  await sql`insert into public.profiles (id, nickname) values (${owner}, ${'B432-' + owner.slice(0, 8)}) on conflict do nothing`;
  await sql`insert into auth.users (id) values (${profileId}) on conflict do nothing`;
  await sql`insert into public.profiles (id, nickname) values (${profileId}, ${'B432P-' + profileId.slice(0, 6)}) on conflict do nothing`;
  await sql`insert into public.seasons (id, slug, title, starts_on, ends_on, board_seed, route_version, status)
           values (${seasonId}, ${'sb432-' + seasonId.slice(0,8)}, 'SB432', current_date, current_date, 1, 'large-season-v1', 'active')`;
  await sql`insert into public.season_players (season_id, profile_id, position, is_active) values (${seasonId}, ${profileId}, 10, true) on conflict do nothing`;

  const boundary = d('2026-10-01T00:00:00.000Z');
  await sql.begin(async (tx) => {
    await setTriumphAchievementLaunchBoundaryForTests(tx, { key: 'test_04_3_2_fullteam', startedAt: boundary, note: 'stage 04.3.2 full team' });
  });

  const setId = (await sql<{ id: string }[]>`select id from public.card_sets limit 1`)[0]?.id ?? randomUUID();
  if (!(await sql<{ id: string }[]>`select id from public.card_sets where id=${setId}`)[0]) {
    await sql`insert into public.card_sets (id, kind, title) values (${setId}, 'club', 'S')`;
  }
  const clubId = randomUUID();
  const nationalTeamId = randomUUID();
  await sql`insert into public.clubs (id, name, slug) values (${clubId}, ${'FC-' + clubId.slice(0,6)}, ${'fc-' + clubId.slice(0,8)}) on conflict do nothing`;
  await sql`insert into public.national_teams (id, name, slug) values (${nationalTeamId}, ${'NT-' + nationalTeamId.slice(0,6)}, ${'nt-' + nationalTeamId.slice(0,8)}) on conflict do nothing`;

  const mkClubCard = async (player: string, role: string, slug: string) => {
    const id = randomUUID();
    await sql`insert into public.cards (id, set_id, player_name, club_id, club_name, role_group, rarity, player_slug)
             values (${id}, ${setId}, ${player}, ${clubId}::uuid, ${'ClubName'}, ${role}, 'common', ${slug})`;
    return id;
  };
  const mkNatCard = async (player: string, role: string, extKey: string) => {
    const id = randomUUID();
    await sql`insert into public.cards (id, set_id, player_name, national_team_id, role_group, rarity, external_player_id)
             values (${id}, ${setId}, ${player}, ${nationalTeamId}::uuid, ${role}, 'common', ${extKey})`;
    return id;
  };
  const giveCard = async (cardId: string, when?: Date) => {
    await sql`insert into public.card_instances (card_id, owner_id, season_id, obtained_from, created_at)
             values (${cardId}, ${profileId}, ${seasonId}, 'pack', ${(when ?? new Date('2026-09-01T00:00:00Z')).toISOString()})`;
  };
  const receipt = async (cardId: string, when: Date, payload: { clubId?: string | null; nationalTeamId?: string | null; playerName: string; rarity?: 'common' | 'rare' | 'epic' | 'legend' }) => {
    return await sql.begin((tx) => ingestCollectionCardReceipt(tx, {
      profileId, seasonId, occurredAt: when, sourceEventKey: `b432:${cardId}:${profileId}:${when.toISOString()}`,
      cardId, rarity: payload.rarity ?? 'common', setId,
      clubId: payload.clubId ?? null, nationalTeamId: payload.nationalTeamId ?? null,
      clubName: payload.clubId ? 'ClubName' : null,
      playerName: payload.playerName,
    }));
  };
  const fullTeamMetric = async () => {
    // Real old-achievement metric calculation path (used by syncReliableAchievementMetricsForProfile -> loadAdditionalAchievementMetrics).
    return await countFullTeamsForProfile(sql, profileId);
  };
  const countTeamAwards = async () =>
    Number((await sql<{ c: number }[]>`select count(*)::int as c from public.triumph_chests where profile_id=${profileId} and direction='collection' and source_event_id like 'collection:collection_full_team_first:%'`)[0]?.c ?? 0);
  const finalizeAllPending = async (now: Date) => {
    // 04.3.3: project calendar boundary is 09:00 MSK; +6h ensures passed UTC-midnight helpers are past boundary.
    const safeNow = new Date(now.getTime() + 6 * 60 * 60 * 1000);
    await sql.begin((tx) => finalizePendingTriumphAchievementDayAwards(tx, { profileId, now: safeNow }));
  };

  // CLUB: already complete before boundary (old full) + duplicate after start => old metric counts it, no chest.
  const clubRoles = ['GK','DEF','DEF','DEF','MID','MID','MID','FWD','FWD','FWD','DEF','MID'];
  const clubCards: string[] = [];
  for (let i=0;i<12;i++) clubCards.push(await mkClubCard(`C${i}`, clubRoles[i]!, `c${i}-${clubId.slice(0,4)}`));
  for (let i=0;i<11;i++) await giveCard(clubCards[i]!, new Date('2026-09-20T00:00:00Z')); // before boundary => historically complete
  assert.equal(await fullTeamMetric(), 1, 'old full club team must be counted by real achievement metric');
  await giveCard(clubCards[11]!);
  await receipt(clubCards[11]!, plusDays(boundary, 2), { clubId, playerName: 'C11' }); // post-start receipt, but team was already complete
  await finalizeAllPending(plusDays(boundary, 3));
  assert.equal(await countTeamAwards(), 0, 'historically complete club must not grant triumph chest');
  await receipt(clubCards[11]!, plusDays(boundary, 3), { clubId, playerName: 'C11' }); // duplicate/no-op
  await finalizeAllPending(plusDays(boundary, 4));
  assert.equal(await countTeamAwards(), 0, 'duplicate/no-op must not grant chest');

  // NATIONAL: missing 4th role (no FWD among first 11) => not complete.
  const natRoles = ['GK','DEF','DEF','DEF','MID','MID','MID','MID','MID','MID','MID','FWD'];
  const natCards: string[] = [];
  for (let i=0;i<12;i++) {
    natCards.push(await mkNatCard(`N${i}`, natRoles[i]!, `nat-${nationalTeamId.slice(0,4)}-${i}`));
  }
  for (let i=0;i<10;i++) { await giveCard(natCards[i]!); await receipt(natCards[i]!, plusDays(boundary, 10+i), { nationalTeamId, playerName: `N${i}` }); }
  assert.equal(await fullTeamMetric(), 1, 'national team without 4th role / incomplete must not be counted as extra full team');
  assert.equal(await countTeamAwards(), 0);
  // 11th card still no FWD
  await giveCard(natCards[10]!); await receipt(natCards[10]!, plusDays(boundary, 20), { nationalTeamId, playerName: 'N10' });
  await finalizeAllPending(plusDays(boundary, 21));
  assert.equal(await countTeamAwards(), 0, '11 cards but missing 4th role must not grant chest');
  assert.equal(await fullTeamMetric(), 1, 'missing 4th role means team is not complete');

  // 12th card adds FWD => first legal transition 10/11-no-role -> complete
  await giveCard(natCards[11]!); await receipt(natCards[11]!, plusDays(boundary, 22), { nationalTeamId, playerName: 'N11' });
  await finalizeAllPending(plusDays(boundary, 23));
  assert.equal(await countTeamAwards(), 1, 'national team transition to complete must grant exactly one chest');
  assert.equal(await fullTeamMetric(), 2, 'old metric must count both complete club and complete national team');

  await sql.end({ timeout: 5 });
});
