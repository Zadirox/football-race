import { randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { expect, test } from 'vitest';
import { applyBonus2Package, ISOLATED_DB_MARKER_KEY, ISOLATED_DB_MARKER_VALUE } from '@/lib/bonus2/apply/accrual-apply';
import { CATCHUP_DISTANCE_RULES_VERSION } from '@/lib/bonus2/catchup/distance';

const databaseUrl = process.env.WINTER_CAPITAL_TEST_DB ?? '';
test.skipIf(!databaseUrl)('Банк компенсации и однократная выдача после смены версии', async () => {
  const url = new URL(databaseUrl);
  expect(url.hostname).toBe('127.0.0.1');
  expect(url.pathname).toMatch(/^\/footballrace_regression/);
  const sql = postgres(databaseUrl);
  const profileId = randomUUID(), seasonId = randomUUID();
  try {
    await sql`insert into auth.users (id) values (${profileId})`;
    await sql`insert into profiles (id,nickname) values (${profileId},${'D'+profileId.slice(0,8)})`;
    await sql`insert into seasons (id,slug,title,starts_on,ends_on,board_seed,route_version,status)
      values (${seasonId},${seasonId},'B9.1','2026-04-01','2026-04-30',1,'large-season-v1','active')`;
    await sql`insert into bonus2_engine_settings(key,value) values
      (${ISOLATED_DB_MARKER_KEY},${sql.json({ marker: ISOLATED_DB_MARKER_VALUE })}) on conflict do nothing`;
    await sql`insert into dice(season_id,profile_id,tier,sides,source)
      select ${seasonId},${profileId},'gold',6,'admin' from generate_series(1,8)`;
    const ordinary = () => sql`select * from dice where profile_id=${profileId} and source='admin' order by id`;
    const before = await ordinary();
    for (const day of [1,2,3,4,5,6]) {
      await sql`insert into catchup_daily_snapshots(season_id,profile_id,game_date,anchor_top3_avg_points,
        anchor_top3_avg_position,anchor_active_count,player_points,player_position,points_gap_ratio,distance_gap_ratio,
        points_multiplier,distance_reward_tier,rules_version,engine_mode,source,payload)
        values (${seasonId},${profileId},${'2026-04-0'+day},100,100,3,0,${day===1?85:30},0,${day===1?0.15:0.7},
        1,${day===1?'wood_1':'silver_3'},${CATCHUP_DISTANCE_RULES_VERSION},'enabled','b91','{}')`;
    }
    const apply = (day:number, rulesVersion:string=CATCHUP_DISTANCE_RULES_VERSION) =>
      applyBonus2Package(sql,{performanceEvaluations:[],pointsCompensations:[],distanceCompensations:[{
        seasonId,profileId,gameDate:'2026-04-0'+day,engineMode:'enabled',rulesVersion,
        availablePredictions:day===6?0:10,answeredPredictions:day===5?7:day===6?0:8,hasAnyAvailablePredictions:day!==6,
        playerPosition:100,anchor:{top3AveragePosition:100,activeCount:3,topProfileIds:[]},
        unusedCompensationCubesBefore:0,
      }]},{mode:'enabled',databaseUrl});
    await expect(apply(7)).rejects.toThrow('снимка дистанции');
    expect((await apply(1)).diceInserted).toBe(1);
    expect.soft((await apply(1,'other')).diceInserted).toBe(0);
    const race = await Promise.all([apply(2),apply(2)]);
    expect(race[0].diceInserted+race[1].diceInserted).toBe(3);
    expect.soft((await apply(3)).diceInserted).toBe(2);
    expect.soft((await apply(4)).diceInserted).toBe(0);
    await sql`update dice set consumed_at=now() where profile_id=${profileId} and source='catchup' and tier='wood'`;
    for (const day of [4,5,6]) expect((await apply(day)).diceInserted).toBe(0);
    const dice = await sql`select tier,sides,count(*)::int as n from dice where profile_id=${profileId}
      and source='catchup' group by tier,sides order by sides`;
    expect.soft([...dice]).toEqual([{tier:'wood',sides:2,n:1},{tier:'silver',sides:4,n:5}]);
    expect(await ordinary()).toEqual(before);
    const [days] = await sql`select count(*)::int as n,count(snapshot_id)::int as linked,max(bank_unused_after) as bank
      from catchup_distance_awards where profile_id=${profileId}`;
    expect(days).toMatchObject({n:6,linked:6,bank:6});
  } finally { await sql.end(); }
});
