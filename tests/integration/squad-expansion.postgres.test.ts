import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import postgres, { type Sql } from 'postgres';
import { expect, test, vi } from 'vitest';
import { getMyLineup, listLineupMatches, upsertLineupSlot } from '@/lib/repo/lineups';
import { listSquad52Matches, readSquad52, saveSquad52, SQUAD_52_RULE } from '@/lib/repo/squad-expansion';
import { blankDraft, type SquadDraft, type Role } from '@/lib/squad-expansion/engine';
import { keepSquad52Absences } from '@/lib/squad-expansion/official-absences';
import { gameDayWindow, mskParts, shiftGameDate } from '@/lib/time';

const url = process.env.SQUAD_52_TEST_DB;
const clubSet = '00000000-0000-0000-0000-00000000c002';
const cards = [
  ['GK','Давид Райя','arsenal','david-raya'],
  ['DEF','Вильям Салиба','arsenal','william-saliba'],
  ['MID','Деклан Райс','arsenal','declan-rice'],
  ['FWD','Виктор Дьёкереш','arsenal','viktor-gyokeres'],
  ['MID','Бруну Фернандеш','manchester-united','bruno-fernandes'],
  ['DEF','Юрриен Тимбер','arsenal','jurrien-timber'],
  ['DEF','Диогу Далот','manchester-united','diogo-dalot'],
  ['DEF','Салиба · вариант','arsenal','william-saliba'],
  ['FWD','Недопустимый клуб','liverpool','mohamed-salah'],
  ['MID','Без идентичности','arsenal','martin-odegaard'],
] as const;

async function fixture(sql: Sql, profileId = String(randomUUID()), deadlineMs = 4*3600_000) {
  const outsider = randomUUID(), empty = randomUUID(), seasonId = randomUUID();
  const matchday = randomUUID(), matchId = randomUUID(), legacy = randomUUID(), statusMatch = randomUUID();
  const kickoff = new Date(Date.now()+deadlineMs);
  const scope = { profileId,seasonId,matchId };
  const id = (i: number) => templates[i]!.instance;
  const templates = cards.map(([role,name,club,slug]) => ({ role,name,club,slug,player:randomUUID(),card:randomUUID(),instance:randomUUID() }));
  templates[7]!.player = templates[1]!.player;
  await sql.begin(async tx => {
    await tx`insert into auth.users(id) values(${profileId}),(${outsider}),(${empty})`;
    await tx`insert into public.profiles(id,nickname) values
      (${profileId},${'Состав-' +profileId.slice(0,8)}),(${outsider},${'Другой-' +outsider.slice(0,8)}),(${empty},${'Пустая-' +empty.slice(0,8)})`;
    await tx`insert into public.seasons(id,slug,title,starts_on,ends_on,board_seed,route_version,status)
      values(${seasonId},${seasonId},'Состав 5+2',current_date+2,current_date+7,1,'large-season-v1','active')`;
    await tx`insert into public.season_players(season_id,profile_id,position,is_active) values
      (${seasonId},${profileId},81,true),(${seasonId},${empty},81,true)`;
    await tx`insert into public.matchdays(id,season_id,game_date,opens_at,closes_at)
      values(${matchday},${seasonId},(clock_timestamp() at time zone 'Europe/Moscow')::date,now()-interval '1 hour',${kickoff})`;
    for (const match of [matchId,legacy,statusMatch]) {
      await tx`insert into public.matches(id,provider,external_id,league_code,league_title,home_name,away_name,home_logo,away_logo,kickoff_utc)
        values(${match},'football-data',${match},'PL','Премьер-лига','Arsenal FC','Manchester United FC',
          '/crests/arsenal.png','/crests/manchester-united.png',${kickoff})`;
      await tx`insert into public.matchday_matches(matchday_id,match_id) values(${matchday},${match})`;
    }
    for (const match of [matchId,statusMatch]) {
      await tx`insert into public.match_squad_mode_v2(season_id,match_id,rule_version,mode,deadline_at)
        select ${seasonId},id,${SQUAD_52_RULE},'shadow',kickoff_utc from public.matches where id=${match}`;
    }
    for (const [i,t] of templates.entries()) {
      if (i !== 7 && i !== 9) await tx`insert into public.players(id,name,name_normalized) values(${t.player},${t.name},${t.player})`;
      await tx`insert into public.cards(id,set_id,player_name,position,rarity,rating,role_group,club_name,club_id,player_id,photo_url)
        values(${t.card},${clubSet},${t.name},${t.role},'epic',87,${t.role},
          ${t.club==='arsenal'?'Arsenal':t.club==='manchester-united'?'Manchester United':'Liverpool'},
          (select id from public.clubs where slug=${t.club}),${i===9?null:t.player},
          ${'/cards/clubs/'+t.club+'/'+t.slug+'.webp'})`;
      await tx`insert into public.card_instances(id,card_id,owner_id,season_id,obtained_from)
        values(${t.instance},${t.card},${profileId},${seasonId},'pack')`;
    }
  });
  const draft: SquadDraft = {
    main:{ GK:id(0),DEF:id(1),MID:id(2),FWD:id(3),FLEX:id(4) },
    bench:[{cardId:id(5),target:'DEF'},{cardId:id(6),target:'DEF'}], primaryOutfield:['DEF','MID'],
  };
  return { scope,draft,legacy,statusMatch,matchday,outsider,empty,kickoff };
}

test.skipIf(!url)('PostgreSQL: 5+2 atomic, pinned, idempotent and separated from legacy', async () => {
  const address = new URL(url!);
  expect(address.hostname).toBe('127.0.0.1');
  expect(address.pathname).toMatch(/^\/footballrace_regression_squad52/);
  const sql = postgres(address.href,{max:8});
  vi.stubEnv('SQUAD_52_PREVIEW_ENABLED','true');
  try {
    const {scope,draft,legacy,statusMatch,matchday,outsider,empty} = await fixture(sql);
    const { profileId,seasonId,matchId } = scope;
    const run = (draft: SquadDraft,expectedRevision = 0,requestId = randomUUID()) =>
      saveSquad52(scope,{draft,expectedRevision,requestId},sql);
    const read = () => readSquad52(scope,sql);
    const [before] = await sql<{ n:number }[]>`select count(*)::int as n from public.score_events`;
    expect((await read()).cards).toHaveLength(8);
    expect((await readSquad52({...scope,profileId:empty},sql)).cards).toEqual([]);
    await expect(readSquad52({...scope,profileId:outsider},sql)).rejects.toMatchObject({code:'NOT_FOUND'});
    expect((await run(blankDraft())).status).toBe('invalid');
    const invalid = structuredClone(draft);
    invalid.main.FLEX=invalid.main.GK;
    expect((await run(invalid)).status).toBe('invalid');
    invalid.main.FLEX=draft.main.FLEX;
    invalid.bench[0].target='GK';
    expect((await run(invalid)).status).toBe('invalid');
    invalid.bench[0].target='DEF';
    invalid.bench[0].cardId=draft.main.DEF;
    expect((await run(invalid)).message).toContain('уже выбран');
    const alternate = (await read()).cards.find(card=>card.playerName.includes('вариант'))!;
    invalid.bench[0].cardId=alternate.instanceId;
    expect((await run(invalid)).message).toContain('уже выбран');
    invalid.bench[0].cardId=randomUUID();
    expect((await run(invalid)).status).toBe('invalid');
    const partial = blankDraft();
    partial.main.DEF=draft.main.DEF;
    const requestId = randomUUID();
    const [one,two] = await Promise.all([run(partial,0,requestId),run(partial,0,requestId)]);
    expect(one).toEqual(two);
    expect(one).toMatchObject({ok:true,revision:1});
    expect(await run(draft,0,requestId)).toMatchObject({ok:false,status:'conflict'});
    expect(await run(draft,0)).toMatchObject({ok:false,status:'conflict',revision:1});
    expect(await run(draft,1)).toMatchObject({ok:true,revision:2});
    const snapshot = await read();
    expect(snapshot.snapshot.draft).toEqual(draft);
    const old = await upsertLineupSlot({seasonId,profileId,matchId:legacy,slot:'GK',cardInstanceId:draft.main.GK!},sql);
    expect(old).toHaveLength(3);
    await expect(upsertLineupSlot({ ...scope,slot:'GK',cardInstanceId:draft.main.GK! },sql)).rejects.toMatchObject({code:'23514'});
    await expect(sql`insert into public.match_squad_mode_v2(season_id,match_id,rule_version,mode,deadline_at)
      select ${seasonId},id,${SQUAD_52_RULE},'shadow',kickoff_utc from public.matches where id=${legacy}`).rejects.toMatchObject({code:'23514'});
    await expect(sql`update public.match_squad_mode_v2 set mode='shadow' where match_id=${matchId}`).rejects.toMatchObject({code:'23514'});
    await expect(sql.begin(async tx=>{
      await tx`set local role authenticated`;
      await tx`insert into public.match_squad_rosters_v2(season_id,match_id,profile_id) values(${seasonId},${matchId},${empty})`;
    })).rejects.toMatchObject({code:'42501'});
    expect(await run(blankDraft(),2)).toMatchObject({ok:true,revision:3});
    expect((await read()).snapshot.draft).toEqual(blankDraft());
    expect(await run(draft,3)).toMatchObject({ok:true,revision:4});
    expect(await sql`
      select p.id from public.match_squad_paid_seats_v2 p join public.match_squad_rosters_v2 r on r.id=p.roster_id
      where r.match_id=${matchId} and r.profile_id=${profileId}
    `).toHaveLength(5);
    await sql`update public.matches set status='PST' where id=${statusMatch}`;
    expect((await saveSquad52({...scope,matchId:statusMatch},{draft,expectedRevision:0,requestId:randomUUID()},sql)).status).toBe('locked');
    vi.stubEnv('SQUAD_52_PREVIEW_ENABLED','false');
    expect((await read()).snapshot.locked).toBe(true);
    expect(await run(blankDraft(),4)).toMatchObject({ok:false,status:'locked'});
    expect(await run(partial,0,requestId)).toEqual(one);
    expect(await listSquad52Matches(seasonId,[matchId,legacy],sql)).toEqual(new Set([matchId]));
    expect((await getMyLineup(legacy,profileId,seasonId,sql))[0]?.card?.instanceId).toBe(draft.main.GK);
    await sql`update public.matchday_matches set in_scope=false where matchday_id=${matchday} and match_id=${matchId}`;
    vi.stubEnv('SQUAD_52_PREVIEW_ENABLED','true');
    expect(await run(blankDraft(),4)).toMatchObject({ok:false,status:'locked'});
    await sql`update public.card_instances set owner_id=${outsider} where id=${draft.main.GK}`;
    await sql`update public.seasons set status='finished' where id=${seasonId}`;
    const archived = await read();
    expect(archived.snapshot).toMatchObject({locked:true,draft,revision:4});
    expect(archived.cards.find(card=>card.instanceId===draft.main.GK)?.playerName).toBe('Давид Райя');
    const [after] = await sql<{ n:number }[]>`select count(*)::int as n from public.score_events`;
    expect(after).toEqual(before);
  } finally { vi.unstubAllEnvs(); await sql.end(); }
});

test.skipIf(!url)('PostgreSQL: a request waiting on the match lock cannot save past the deadline', async () => {
  const address = new URL(url!);
  expect(address.hostname).toBe('127.0.0.1');
  expect(address.pathname).toMatch(/^\/footballrace_regression_squad52/);
  const sql = postgres(address.href,{max:5});
  vi.stubEnv('SQUAD_52_PREVIEW_ENABLED','true');
  try {
    const {scope,draft,kickoff} = await fixture(sql,undefined,2200);
    const partial = blankDraft();
    partial.main.GK=draft.main.GK;
    await expect(saveSquad52(scope,{requestId:randomUUID(),draft:partial,expectedRevision:0},sql))
      .resolves.toMatchObject({ok:true,revision:1});
    let locked!: () => void;
    const lockAcquired = new Promise<void>(resolve => { locked = resolve; });
    const holding = sql.begin(async tx => {
      await tx`select id from public.matches where id=${scope.matchId} for update`;
      locked();
      await tx`select pg_sleep(greatest(0,extract(epoch from ${kickoff}::timestamptz-clock_timestamp()))+0.1)`;
    });
    await lockAcquired;
    const [saved] = await Promise.all([saveSquad52(scope,{requestId:randomUUID(),draft,expectedRevision:1},sql),holding]);
    expect(saved).toMatchObject({ok:false,revision:1,status:'locked'});
    expect((await readSquad52(scope,sql)).snapshot.draft).toEqual(partial);
  } finally { vi.unstubAllEnvs(); await sql.end(); }
});

test.skipIf(!url)('PostgreSQL: tomorrow’s published fixture accepts a lineup before its matchday opens', async () => {
  const address = new URL(url!);
  expect(address.hostname).toBe('127.0.0.1');
  expect(address.pathname).toMatch(/^\/footballrace_regression_squad52/);
  const sql = postgres(address.href,{max:3});
  try {
    const {scope,draft,legacy,matchday} = await fixture(sql);
    const {year,month,day} = mskParts(new Date());
    const tomorrow = shiftGameDate(new Date(Date.UTC(year,month-1,day)).toISOString().slice(0,10),1);
    const {opensAt,closesAt} = gameDayWindow(tomorrow);
    const kickoff = new Date(opensAt.getTime()+4*3600_000);
    const nextDay = randomUUID();
    await sql`insert into public.matchdays(id,season_id,game_date,opens_at,closes_at)
      values(${nextDay},${scope.seasonId},${tomorrow},${opensAt},${closesAt})`;
    await sql`update public.matchday_matches set matchday_id=${nextDay}
      where match_id=${legacy} and matchday_id=${matchday}`;
    await sql`update public.matches set kickoff_utc=${kickoff} where id=${legacy}`;
    const listed = await listLineupMatches(scope.seasonId,undefined,sql);
    expect(listed.find(match=>match.matchId===legacy)).toMatchObject({locked:false,matchdayId:nextDay});
    const saved = await upsertLineupSlot({ ...scope,matchId:legacy,slot:'GK',cardInstanceId:draft.main.GK! },sql);
    expect(saved.find(slot=>slot.slot==='GK')?.card?.instanceId).toBe(draft.main.GK);
  } finally { await sql.end(); }
});

test.skipIf(!url)('PostgreSQL: a substitute requires two matching confirmed protocols', async () => {
  const address = new URL(url!);
  expect(address.hostname).toBe('127.0.0.1');
  expect(address.pathname).toMatch(/^\/footballrace_regression_squad52/);
  const sql = postgres(address.href,{max:2});
  try {
    const {scope} = await fixture(sql);
    const job = {id:scope.matchId,stage:1,flash:'provider',home:'home',away:'away'};
    const input = (players: object[]) => ({status:'OK',data:{lineups:[
      {side:1,teamId:job.home,gameId:job.flash,players},
      {side:2,teamId:job.away,gameId:job.flash,players:[{playerId:'away-player',kind:0}]},
    ]}});
    const first = input([{playerId:'both',kind:1},{playerId:'only-first',kind:1}]);
    const second = input([{playerId:'both',kind:1},{playerId:'only-first',kind:0}]);
    await sql.begin(tx=>keepSquad52Absences(tx,job,first,'original'));
    await sql.begin(tx=>keepSquad52Absences(tx,{...job,stage:2},second,'different'));
    expect((await sql`select confirmed from public.match_squad_absences_v2 where match_id=${scope.matchId}`)[0]?.confirmed).toBeNull();
    await sql.begin(tx=>keepSquad52Absences(tx,{...job,stage:2},second,'original'));
    const evidence = await sql`select confirmed from public.match_squad_absences_v2 where match_id=${scope.matchId}`;
    expect(evidence[0]?.confirmed).toEqual([{ player:'both',team:'home' }]);
    await sql.begin(tx=>keepSquad52Absences(tx,{...job,stage:2},first,'original'));
    expect(await sql`select confirmed from public.match_squad_absences_v2 where match_id=${scope.matchId}`).toEqual(evidence);
  } finally { await sql.end(); }
});

test.skipIf(!url || !process.env.SQUAD_52_BROWSER_FIXTURE)('seed a standalone local profile and pinned fixture for browser acceptance', async () => {
  const address = new URL(url!);
  expect(address.hostname).toBe('127.0.0.1');
  expect(address.pathname).toMatch(/^\/footballrace_regression_squad52/);
  const sql = postgres(address.href,{max:5});
  try {
    const localEmail = 'squad-'+randomUUID().slice(0,8)+'@example.test';
    const localPassword = randomUUID();
    const key = process.env.SQUAD_52_LOCAL_AUTH_ADMIN;
    expect(key).toBeTruthy();
    const response = await fetch('http://127.0.0.1:39620/auth/v1/admin/users', {
      method:'POST',headers:{ 'content-type':'application/json', apikey:key!, authorization:`Bearer ${key}` },
      body:JSON.stringify({ email:localEmail,password:localPassword,email_confirm:true,role:'authenticated' }),
    });
    expect(response.ok).toBe(true);
    const {id} = await response.json() as {id:string};
    const seed = await fixture(sql,id);
    writeFileSync(process.env.SQUAD_52_BROWSER_FIXTURE!,JSON.stringify({...seed,localEmail,localPassword}));
  } finally { await sql.end(); }
});
