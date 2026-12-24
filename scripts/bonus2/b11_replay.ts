/** Only local HTTP playback of the архивного протокола B11. No live fallback. */
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { readFileSync,readdirSync,rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { coordinated } from '../../lib/bonus2/sstatsCoordinator';
import { loadBonusAnalytics } from '../../lib/repo/bonus2-analytics';
import { db,closeDb } from '../../lib/db';
import { advanceMatchdays } from '../../lib/repo/sync';
import { getMyLineup } from '../../lib/repo/lineups';
import { listCardBonusReportsForProfile } from '../../lib/repo/card-bonus-reports';

const dir=join(process.cwd(),'../audit_bonus_2_0/data/bonus2/cache');
function capture(fragment:string) {
  const file=readdirSync(dir).find(f=>f.includes(fragment));
  assert(file);
  return JSON.parse(readFileSync(join(dir,file),'utf8')).data;
}
const game=capture('Games_list_LeagueId=135_').data.find((g:{id:number})=>g.id===1550218);
const protocol=capture('GameLineups_id=6JLye6uf');
const roster=[
  ['mile-svilar','GK','GK',1.5,94],
  ['leonardo-balerdi','DEF','OF1',1.5,94],
  ['paulo-dybala','MID','OF2',2,125],
  ['santiago-castro','FWD','OF1',1,63],
  ['niccolo-pisilli','MID','OF2',null,null],
] as const;

async function main() {
  const host='postgresql://postgres@127.0.0.1:55491/';
  const name='footballrace_regression_b11_'+randomUUID().replaceAll('-','');
  const admin=postgres(host+'postgres');
  let corrupt=true,requests=0;
  const server=createServer((req,res)=>{
    assert.equal(req.url,'/Ls/GameLineups?id=6JLye6uf');
    assert(!req.headers.apikey);
    requests++;
    const payload=structuredClone(protocol);

    if (corrupt) for (const team of payload.data.lineups) for(const player of team.players)
      if (player.statistics) player.statistics.tacklesWon=true;
    res.end(JSON.stringify(payload));
  });
  await admin.unsafe('create database '+name+' template footballrace_regression_b91');
  try {
    server.listen(0,'127.0.0.1');
    await once(server,'listening');
    const address=server.address();
    assert(address && typeof address!=='string');
    Object.assign(process.env,{DATABASE_URL:host+name,BONUS2_LOCAL_MOCK:'http://127.0.0.1:'+address.port,
      SSTATS_ENABLED:'false',BONUS2_ENGINE_MODE:'enabled',BONUS2_PROD_ENABLE_APPROVED:'OWNER_APPROVED_B3_1',
      BONUS2_ACTIVATION_AT:'2026-12-01T00:00:00Z',BONUS2_ALLOW_BACKGROUND_JOBS:'true',BONUS2_ALLOW_API_REQUESTS:'true',
      BONUS2_ALLOW_ENGINE_WRITES:'true',BONUS2_ALLOW_ACCRUAL_INTEGRATION:'true',BONUS2_UNIFIED_ACCRUAL_ENABLED:'true',
      ACHIEVEMENTS_ENABLED:'true',BONUS2_PERFORMANCE_ACHIEVEMENTS_ENABLED:'true'});
    const sql=db(),season=randomUUID(),day=randomUUID(),match=randomUUID(),club=randomUUID(),set=randomUUID();
    const profiles=[randomUUID(),randomUUID()];
    assert.equal((await sql`select current_database() as name`)[0]?.name,name);
    await sql.unsafe(readFileSync('supabase/migrations/20261224_sstats_limits.sql','utf8').trim());
    await sql.unsafe(readFileSync('supabase/migrations/20261225_bonus2_release.sql','utf8').trim());
    await sql`insert into bonus2_engine_settings(key,value) values ('bonus2_isolated_test_contour','{"marker":"b7_isolated_test_only"}') on conflict do nothing`;
    const registry=execFileSync('python',['-B','scripts/bonus2/b13_registry.py','--commit'],{encoding:'utf8',maxBuffer:4000000});
    const session=await sql.reserve();
    try { await session.unsafe(registry); await session.unsafe(registry); }
    finally { await session.unsafe('rollback'); session.release(); }
    assert.equal((await sql`select count(*)::int as n from player_provider_identities`)[0]?.n,1292);
    await sql`insert into seasons(id,slug,title,starts_on,ends_on,board_seed,route_version,status)
      values(${season},'proof11','Proof','2026-12-01','2026-12-31',1,'large-season-v1','active')`;
    await sql`insert into matchdays(id,season_id,game_date,opens_at,closes_at,status,resolved_at)
      values(${day},${season},'2026-12-04','2026-12-03','2026-12-05','closed',now())`;
    await sql`insert into matches(id,provider,external_id,league_code,league_title,home_name,away_name,kickoff_utc,status,raw,home_score,away_score)
      values(${match},'sstats',${String(game.id)},'SA',${game.season.league.name},${game.homeTeam.name},${game.awayTeam.name},
      ${game.date},'FT',${sql.json(game)},${game.homeResult},${game.awayResult})`;
    await sql`insert into matchday_matches(matchday_id,match_id,canonical_key) values(${day},${match},'proof11')`;
    await sql`insert into clubs(id,name,slug) values(${club},'Roma','roma')`;
    await sql`insert into card_sets(id,kind,title) values(${set},'club','Proof')`;
    for (const profile of profiles) {
      await sql`insert into auth.users(id) values(${profile})`;
      await sql`insert into profiles(id,nickname) values(${profile},${'B11'+profile.slice(0,6)})`;
      await sql`insert into catchup_daily_snapshots(season_id,profile_id,game_date,anchor_top3_avg_points,
        anchor_top3_avg_position,anchor_active_count,player_points,player_position,points_gap_ratio,distance_gap_ratio,
        points_multiplier,distance_reward_tier,rules_version,engine_mode,source,payload)
        values(${season},${profile},'2026-12-04',100,1,3,50,50,0.5,0.5,1.25,'none','b4_catchup_points_v1',${process.argv.includes('--observe')?'shadow':'enabled'},'b11','{}')`;
    }
    const slots=roster.map(()=>randomUUID());
    for (const [i,[slug,role,slot]] of roster.entries()) {
      const profile=profiles[i<3?0:1]!,card=randomUUID(),instance=randomUUID();
      const [identity]=await sql`select card_player_name,role_group from player_provider_identities
        where internal_player_key=${'club:roma:'+slug} and provider='sstats_ls'`;
      assert.equal(identity?.role_group,role);
      await sql`insert into cards(id,set_id,player_name,player_slug,club_id,role_group,rarity,trigger_action,points_on_trigger)
        values(${card},${set},${identity!.card_player_name},${slug},${club},${role},'legend','goal',50)`;
      await sql`insert into card_instances(id,card_id,owner_id,season_id,obtained_from) values(${instance},${card},${profile},${season},'admin')`;
      await sql`insert into lineup_slots(id,season_id,matchday_id,match_id,profile_id,card_instance_id,slot)
        values(${slots[i]!},${season},${day},${match},${profile},${instance},${slot})`;
    }
    await sql.unsafe(readFileSync('supabase/migrations/20261226_b15_card_key_map.sql','utf8').trim());
    await sql.unsafe(readFileSync('supabase/migrations/20261227_b154_observe_budget_reserve.sql','utf8').trim());
    await sql.unsafe(readFileSync('supabase/migrations/20261228_b16_protocols.sql','utf8').trim());
    if (process.argv.includes('--observe')) {

      corrupt=false;
      const {runFinishedCardBonuses}=await import('../../lib/bonus2/apply/automation');
      const run=()=>runFinishedCardBonuses({observeOnly:true,maxRetries:0});
      const result=await run();
      console.log(result);
      assert.equal(result.evaluationsStored,5);
      assert.equal(result.snapshotsStored,32);
      assert.equal(result.progress?.loaded,1);
      assert.equal(result.progress?.stable,0);
      const lineup=await getMyLineup(match,profiles[0]!,season,sql);
      assert.equal(lineup.filter(s=>s.performanceStats && !s.performanceStats.stable && !s.bonusAwarded).length,3);
      assert.equal((await sql`select count(*)::int n from bonus2_observations`)[0]?.n,0);
      assert.equal(requests,1);
      const repeated=await run();
      assert.equal(repeated.snapshotsStored,0);
      assert.equal(repeated.evaluationsStored,0);
      assert.equal((await sql`select count(*)::int n from player_match_stat_snapshots`)[0]?.n,32);
      assert.equal((await sql`select count(*)::int n from bonus2_checks where next_at<first_ft+interval '6 hours' and reason is null`)[0]?.n,0);
      // Только изолированный PostgreSQL и подставной транспорт, без запросов в интернет.
      if (process.argv.includes('--transport')) {
        const {SstatsClient}=await import('../../lib/bonus2/client');
        const key=randomUUID();
        const saved={...process.env};
        Object.assign(process.env,{RENDER:'true',SSTATS_ENABLED:'true',SSTATS_API_KEY:key});
        try {
          let sends=0;
          const options={lane:'observe' as const,usePersonalKey:true,maxRetries:0,minIntervalMs:0,
            cacheDir:join(tmpdir(),'fr-b96',name),fetchImpl:async(url:Parameters<typeof fetch>[0],init?:RequestInit)=>{
              sends++;
              const headers=new Headers(init?.headers);
              assert.equal(headers.get('accept-encoding'),'br, gzip');
              assert.equal(headers.get('apikey'),key);
              assert.equal(init?.redirect,'error');
              const target=new URL(String(url));
              assert.equal(target.origin,'https://eu.api.sstats.net');
              const id=target.searchParams.get('id');
              if(id==='http') return new Response(null,{status:503});
              if(id==='headers') throw new DOMException('timeout','TimeoutError');
              if(id==='body') return new Response(new ReadableStream({start(c){c.error(new DOMException('timeout','TimeoutError'))}}));
              if(id==='invalid') return new Response('invalid');
              return Response.json(protocol);
            }};
          const client=new SstatsClient(options);
          const route='/Ls/GameLineups';
          await assert.rejects(client.getJson('/Account/Info',{}));
          await assert.rejects(new SstatsClient({...options,baseUrl:'https://eu.api.sstats.net.invalid'}).getJson(route,{}));
          assert.equal(sends,0);
          for(const [id,code] of Object.entries({http:'provider_http_503',headers:'headers_timeout',body:'body_timeout',invalid:'invalid_json'}))
            await assert.rejects(client.getJson(route,{id}),{code});
          assert.equal((await client.getJson(route,{id:'valid'})).status,200);
          assert.equal((await client.getJson(route,{id:'valid'})).fromCache,true);
          assert.equal(sends,5);
          assert.deepEqual(client.stats.attempts.map(a=>a.http),[503,null,200,200,200]);
          assert.equal(JSON.stringify(client.stats.attempts).includes(key),false);
          console.log('B16 transport OK');
        } finally {process.env=saved}
      }
      await sql`update sstats_budget set b16_reserved=519`;
      const exhausted=await run();
      assert.ok(exhausted.budgetExhausted && !exhausted.httpRequests);
      assert.equal(requests,1);
      const {fixture}=await loadBonusAnalytics(profiles[0],season);
      assert.equal(fixture.forms.length,3);
      assert.ok(fixture.forms.every(f=>Number.isFinite(f.lastMatches[0]?.rating) && Number.isFinite(f.lastMatches[0]?.goals)));
      assert.ok(fixture.accrualHistory.every(r=>r.status==='preliminary'));
      // Чужой выставленный футболист есть в личной коллекции без слота.
      await sql`insert into card_instances(id,card_id,owner_id,season_id,obtained_from)
        select gen_random_uuid(),ci.card_id,${profiles[0]!},ci.season_id,'admin'
        from lineup_slots l join card_instances ci on ci.id=l.card_instance_id
        where l.id=${slots[4]!}`;
      const expanded=(await loadBonusAnalytics(profiles[0],season)).fixture;
      assert.equal(expanded.forms.length,4);
      const partial=expanded.forms.find(f=>f.instanceIds?.length && f.lastMatches[0]?.rating===null)!;
      assert.equal(partial.lastMatches.length,1);
      assert.equal(partial.lastMatches[0]?.rating,null);
      assert.ok(partial.lastMatches[0]!.minutesPlayed!>0);
      assert.equal(partial.lastMatches[0]?.performanceMultiplier,null);
      assert.deepEqual(expanded.accrualHistory,fixture.accrualHistory);
      if (process.argv.includes('--render')) {
        const React=await import('react');
        const {renderToStaticMarkup}=await import('react-dom/server');
        const {SearchParamsContext}=await import('next/dist/shared/lib/hooks-client-context.shared-runtime.js');
        require.extensions['.css']=mod=>{mod.exports=new Proxy({},{get:(_,key)=>key==='__esModule'?false:String(key)})};
        Object.assign(globalThis,{React});
        const {ArtForm}=await import('../../app/(game)/analytics/AnalyticsArtViews');
        const html=renderToStaticMarkup(React.createElement(SearchParamsContext.Provider,{value:new URLSearchParams()},
          React.createElement(ArtForm,{fixture,catalogCards:[],demo:false,onHistory:()=>{}})));
        assert.ok(html.includes(fixture.forms[0]!.playerName));
        const {writeFileSync}=await import('node:fs');
        writeFileSync(join(tmpdir(),'b16_form.html'),html);
      }
      console.log(await sql`select count(*) n,sum(awarded_points) points,count(snapshot_id) stats from player_performance_evaluations`);
      assert.equal((await sql`select count(*)::int n from player_performance_evaluations where snapshot_id is not null and finalized_at is null and awarded_points=0`)[0]?.n,5);
      assert.equal((await sql`select count(*)::int n from player_performance_evaluations where status='pending_unknown'
        and source_stats->>'rating' is null and (source_stats->>'minutesPlayed')::int>0 and not finalizable_now`)[0]?.n,1);
      return;
    }
    const tick=async()=> (await advanceMatchdays()).errors.sort();
    assert.deepEqual(await tick(),[]);
    assert.equal(requests,0);
    const due=async()=>sql`update bonus2_checks set next_at=now() where next_at is not null and phase<>'late'`;
    await due();
    assert.deepEqual(await tick(),slots.map(id=>'stats:'+id+':no_matching_player_stats').sort());
    corrupt=false;
    for(let i=0;i<6;i++) {
      await due();
      assert.deepEqual(await tick(),['pending:'+slots[4]+':evaluation_not_finalizable']);
      if (!i) assert.equal((await sql`select * from player_performance_evaluations`).length,0);
    }
    assert.deepEqual(await tick(),[]);
    assert.equal(requests,7);
    assert.equal((await sql`select * from bonus2_checks where next_at is null and attempt=7`).length,1);
    for(const [i,[slug,role,slot,multiplier,total]] of roster.entries()){
      const profile=profiles[i<3?0:1]!;
      const row=(await getMyLineup(match,profile,season,sql)).find(r=>r.slot===slot);
      const items=(await listCardBonusReportsForProfile(profile,season,sql)).flatMap(r=>r.items).filter(r=>r.lineupSlotId===slots[i]);
      const entries=await sql`select e.proven_multiplier::float as x,a.total_points,
        (select sum(points)::int from score_events where ref_id in (e.lineup_slot_id,a.id)) as credited
        from player_performance_evaluations e join catchup_points_awards a on a.source_event_key='card_bonus:'||e.lineup_slot_id
        where e.lineup_slot_id=${slots[i]!}`;
      if (!multiplier) {
        assert(!row?.bonusAwarded && !items.length && !entries.length);
        assert.equal((await sql`select id from player_performance_evaluations where lineup_slot_id=${slots[i]!}`).length,0);
      } else {
        assert.deepEqual(entries.map(x=>[x.x,x.total_points,x.credited]),[[multiplier,total,total]]);
        assert(row?.bonusAwarded && row.bonusEventId && row.bonusAwardedAt && row.performanceMultiplier===multiplier);
        assert.deepEqual(items.map(x=>x.points),[total]);
      }
      console.log(slug,role,multiplier,total);
    }
    const grants=await sql`select achievement_id from achievement_grants where profile_id=${profiles[0]!}
      and achievement_id in ('form_spark','match_of_life','team_balance')`;
    assert.equal(grants.length,3);
    await sql`update sstats_budget set daily_limit=210,observe_reserved=60,starts='{}',daily_starts=array_fill(
      (extract(epoch from now())*1000)::bigint,array[149])`;
    let sends=0;
    const reserve=(key:string,lane:'observe'|'sync'='sync')=>coordinated(new URL('http://127.0.0.1/'+key),{},1000,0,async()=>{
      sends++;
      return Response.json({status:'OK'});
    },undefined,false,lane);
    const statuses=await Promise.all(['a','b'].map(async k=>(await reserve(k)).status));
    assert.deepEqual(statuses.sort(),[200,429]);
    assert.equal(sends,1);
    assert.equal((await sql`select cardinality(daily_starts) n from sstats_budget`)[0]?.n,150);
    assert.equal((await reserve('reserved','observe')).status,200);
    await sql`update sstats_budget set daily_starts=array_fill((extract(epoch from now())*1000)::bigint,array[210])`;
    assert.equal((await reserve('exhausted','observe')).status,429);
    await sql`update sstats_budget set daily_starts[1]=0`;
    assert.equal((await reserve('c','observe')).status,200);
    assert.equal(sends,3);
    const analytics=await loadBonusAnalytics(profiles[0],season);
    assert.equal(analytics.teamOfWeek.weeks[0]?.totalConfirmedCandidates,4);
    assert.equal(analytics.teamOfWeek.weeks[0]?.coverageStatus,'incomplete');
    console.log('B13 quota, analytics and replay verified',grants.length);
  } finally {
    server.close();
    await closeDb();
    await admin.unsafe('drop database '+name+' with (force)');
    await admin.end();
    rmSync(join(tmpdir(),'fr-b96',name),{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e.message,e.code);process.exitCode=1});
