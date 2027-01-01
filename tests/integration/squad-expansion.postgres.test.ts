import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import postgres, { type Sql } from 'postgres';
import { expect, test, vi } from 'vitest';
import { getMyLineup, listLineupMatches, upsertLineupSlot } from '@/lib/repo/lineups';
import { listSquad52Matches, projectPaidSquads, readSquad52, saveSquad52, SQUAD_52_RULE } from '@/lib/repo/squad-expansion';
import { blankDraft, type SquadDraft, type Role } from '@/lib/squad-expansion/engine';
import { keepSquad52Absences } from '@/lib/squad-expansion/official-absences';
import { gameDayWindow, mskParts, shiftGameDate } from '@/lib/time';
import { activatePaidSquadDay } from '@/lib/squad-expansion/cutover';
import { SQUAD_52_PAID_RULE } from '@/lib/squad-expansion/paid';
import { applyBonus2Package, ISOLATED_DB_MARKER_KEY, ISOLATED_DB_MARKER_VALUE } from '@/lib/bonus2/apply/accrual-apply';
import { evaluateSlot } from '@/lib/bonus2/apply/evaluate-slot';
import { normalizeLineupPlayer } from '@/lib/bonus2/performance/normalize';
import { CATCHUP_POINTS_RULES_VERSION } from '@/lib/bonus2/catchup/points';
import { processProtocol } from '@/lib/bonus2/apply/protocols';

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

test.skipIf(!url)('PostgreSQL: paid squad cutover, confirmed substitute and five ordinary awards with no cap', async () => {
  const address = new URL(url!);
  expect(address.hostname).toBe('127.0.0.1');
  expect(address.pathname).toMatch(/^\/footballrace_regression_squad52/);
  const sql = postgres(address.href,{max:6});
  try {
    const {scope,draft,legacy,matchday} = await fixture(sql);
    const {seasonId,profileId}=scope;
    const day=shiftGameDate(new Date().toISOString().slice(0,10),3);
    const nextDay=randomUUID();
    const {opensAt,closesAt}=gameDayWindow(day);
    const kickoff=new Date(opensAt.getTime()+4*3600_000);
    await sql`insert into public.matchdays(id,season_id,game_date,opens_at,closes_at)
      values(${nextDay},${seasonId},${day},${opensAt},${closesAt})`;
    await sql`update public.matchday_matches set matchday_id=${nextDay}
      where match_id=${legacy} and matchday_id=${matchday}`;
    await sql`update public.matches set kickoff_utc=${kickoff} where id=${legacy}`;
    await upsertLineupSlot({...scope,matchId:legacy,slot:'GK',cardInstanceId:draft.main.GK!},sql);
    await upsertLineupSlot({...scope,matchId:legacy,slot:'OF1',cardInstanceId:draft.main.DEF!},sql);
    await expect(activatePaidSquadDay(sql,day,1,true)).resolves.toEqual({matches:1,rosters:1,cards:2});
    expect(await sql`select id from public.lineup_slots where match_id=${legacy}`).toHaveLength(2);
    await expect(activatePaidSquadDay(sql,day,1,false)).resolves.toEqual({matches:1,rosters:1,cards:2});
    const context={...scope,matchId:legacy};
    expect((await readSquad52(context,sql)).snapshot.draft.main.DEF).toBe(draft.main.DEF);
    await expect(upsertLineupSlot({...context,slot:'OF2',cardInstanceId:draft.main.MID!},sql)).rejects.toMatchObject({code:'23514'});
    expect(await saveSquad52(context,{draft,expectedRevision:1,requestId:randomUUID()},sql)).toMatchObject({ok:true});

    const flash='game-'+legacy, home='home-'+legacy, away='away-'+legacy;
    const playedAt=new Date(Date.now()-28*3600_000);
    const game={ statusName:'Finished',id:'sa-'+legacy,flashId:flash,date:playedAt.toISOString(),homeResult:2,awayResult:1,
      homeTeam:{id:'10',flashId:home},awayTeam:{id:'20',flashId:away},season:{league:{id:39}} };
    const [roster]=await sql`select id,revision from public.match_squad_rosters_v2 where match_id=${legacy}`;
    expect(roster).toBeDefined();
    const entries=await sql`select slot,card_instance_id,role_group, card_facts->>'side' as side from public.match_squad_entries_v2
      where roster_id=${roster!.id} and revision=${roster!.revision}`;
    const played: ReturnType<typeof normalizeLineupPlayer>[]=[];
    for(const entry of entries){
      const team=entry.side==='home'?home:away;
      const teamSa=entry.side==='home'?'10':'20';
      await sql`update public.match_squad_entries_v2 set card_facts=card_facts||${sql.json({
        provider:{player:entry.card_instance_id,teamSa,teamLs:team},
      })} where roster_id=${roster!.id} and revision=${roster!.revision} and slot=${entry.slot}`;
      if(entry.slot==='DEF') continue;
      played.push(normalizeLineupPlayer({playerId:entry.card_instance_id,kind:0,statistics:{minutesPlayed:90,rating:9}},
        {provider:'sstats_ls',providerMatchId:flash,teamId:team}));
    }
    await sql`update public.matches set status='FT',kickoff_utc=${playedAt},home_score=2,away_score=1 where id=${legacy}`;
    await sql`insert into public.bonus2_match_links(match_id,provider,external_id,league_code,kickoff,home_name,away_name,game,evidence,verified_at)
      select id,provider,external_id,league_code,kickoff_utc,home_name,away_name,${sql.json(game)},'isolated',${playedAt}
      from public.matches where id=${legacy}`;
    await sql`insert into public.bonus2_protocol_queue(match_id,stage) values(${legacy},1)`;
    const fetchData=async()=>({status:'OK',data:{lineups:[home,away].map((team,index)=>({
      side:index+1,gameId:flash,teamId:team,
      players:entries.filter(e=>(e.side==='home'?home:away)===team).map(e=>({
        playerId:e.card_instance_id,kind:e.slot==='DEF'?1:0,statistics:e.slot==='DEF'?null:{minutesPlayed:90,rating:9},
      })),
    }))}});
    const extract=({player}:{player:string})=>played.find(row=>row.providerPlayerId===player);
    const job={id:legacy,flash,home,away,stage:1,paid:true};
    await processProtocol(sql,job,fetchData,extract);
    expect(await projectPaidSquads(sql,()=>true)).toBe(0);
    const [first]=await sql`select stage,next_at-first_at>=interval '18 hours' as spaced from public.bonus2_protocol_queue where match_id=${legacy}`;
    expect(first).toMatchObject({stage:2,spaced:true});
    // Controlled clock: simulate the next independent fetch 18 hours later.
    await sql`update public.bonus2_protocol_queue set first_at=${new Date(playedAt.getTime()+6*3600_000)},next_at=now()
      where match_id=${legacy}`;
    await processProtocol(sql,{...job,stage:2},fetchData,extract);
    expect(await projectPaidSquads(sql,()=>true)).toBe(5);
    expect(await projectPaidSquads(sql,()=>true)).toBe(0);
    const slots=await sql`select id,slot,card_instance_id from public.lineup_slots where match_id=${legacy}`;
    expect(slots.find(r=>r.slot==='DEF')?.card_instance_id).toBe(draft.bench[0].cardId);
    expect(slots.map(r=>r.card_instance_id)).not.toContain(draft.bench[1].cardId);
    expect(slots.map(r=>r.card_instance_id)).not.toContain(draft.main.DEF);
    await expect(sql`delete from public.lineup_slots where id=${slots[0]!.id}`).rejects.toMatchObject({code:'23514'});
    await sql`insert into public.bonus2_engine_settings(key,value) values
      (${ISOLATED_DB_MARKER_KEY},${sql.json({marker:ISOLATED_DB_MARKER_VALUE})}) on conflict(key) do nothing`;
    const snapshotId=randomUUID();
    await sql`insert into public.catchup_daily_snapshots
      (id,season_id,profile_id,game_date,anchor_top3_avg_points,anchor_top3_avg_position,anchor_active_count,
       player_points,player_position,points_gap_ratio,distance_gap_ratio,points_multiplier,distance_reward_tier,rules_version,engine_mode,source,payload)
      values(${snapshotId},${seasonId},${profileId},${day},100,1,3,50,50,0.5,0.5,1.5,'none',
      ${CATCHUP_POINTS_RULES_VERSION},'enabled','test','{}')`;
    const packs=slots.map(slot=>{
      const card=entries.find(e=>e.card_instance_id===slot.card_instance_id)!;
      const stats=played.find(row=>row.providerPlayerId===slot.card_instance_id)!;
      return evaluateSlot({seasonId,profileId,matchId:legacy,matchdayId:nextDay,lineupSlotId:slot.id,
        cardInstanceId:slot.card_instance_id,cardRarity:'epic',positionGroup:card.role_group,gameDate:day,multiplier:1.5,snapshotId},stats);
    });
    for(const pack of packs) await Promise.all([1,2].map(()=>applyBonus2Package(sql,pack,{mode:'enabled',databaseUrl:address.href})));
    const [score]=await sql`select count(*)::int as count, sum(points)::int as total
      from public.score_events where season_id=${seasonId} and profile_id=${profileId}`;
    expect(score).toEqual({count:10,total:600});
    expect((await readSquad52(context,sql)).protocol?.filter(row=>row.status==='confirmed')).toHaveLength(5);
    expect(await sql`select * from public.match_squad_mode_v2 where match_id=${legacy} and rule_version=${SQUAD_52_PAID_RULE}`).toHaveLength(1);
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
