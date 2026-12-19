import { randomUUID } from 'node:crypto';
import { expect, test, vi } from 'vitest';
import { db, closeDb } from '@/lib/db';
import { submitRollAction } from '@/lib/actions/game';
import { resolveSecondChanceAction } from '@/lib/actions/tactical';
import { winterPassDay } from '@/lib/game/winter-pass-calendar';

const login = vi.hoisted(() => ({ profileId: '' }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
 getViewer: async () => ({ profileId: login.profileId, nickname: 'Зимняя проверка', role: 'player' }),
}));

const conn = process.env.WINTER_CAPITAL_TEST_DB;
test.skipIf(!conn)('зимний пропуск ограничивает параллельные броски, не списывает дубль и сохраняет кубики', async () => {
 const uri=new URL(conn!);
 expect(uri.hostname).toBe('127.0.0.1');
 expect(uri.pathname.startsWith('/footballrace_regression')).toBe(true);
 vi.stubEnv('DATABASE_URL',conn);
 vi.stubEnv('WINTER_TACTICALS_ENABLED','false');
 vi.stubEnv('ACHIEVEMENTS_ENABLED','false');
 vi.stubEnv('WINTER_PASS_ENABLED','true');
 const sql=db();
 const [clock]=await sql<{ now: Date }[]>`select clock_timestamp() as now`;
 const start=new Date(clock!.now.getTime()-6*3_600_000).toISOString().slice(0,10);
 expect(winterPassDay(start,clock!.now)?.allowance).toBe(3);
 vi.stubEnv('WINTER_PASS_START_DATE',start);
 const season=randomUUID(), day=randomUUID(), player=randomUUID();
 login.profileId=player;
 const key=randomUUID();
 const roll=(idempotencyKey:string)=>submitRollAction({matchdayId:day,tier:'wood',idempotencyKey});
 const random=vi.spyOn(Math,'random').mockReturnValue(0);
 try {
   await sql.begin(async tx => {
     await tx`insert into auth.users(id) values (${player})`;
     await tx`insert into public.profiles(id,nickname) values (${player},${'Pass '+player.slice(0,8)})`;
     await tx`insert into public.seasons(id,slug,title,starts_on,ends_on,board_seed,route_version,status) values(${season},${season},'QA pass',current_date,current_date+1,1,'large-season-v1','active')`;
     await tx`insert into public.matchdays(id,season_id,game_date,opens_at,closes_at) values(${day},${season},current_date,now()-interval '1 hour',now()+interval '1 hour')`;
     await tx`insert into public.season_players(season_id,profile_id,position) values (${season},${player},80)`;
   });
   expect(await roll(randomUUID())).toMatchObject({ok:false,code:'NO_DICE'});
   await sql`insert into public.dice(season_id,profile_id,tier,sides,source) values (${season},${player},'wood',2,'admin')`;
   expect(await roll(randomUUID())).toMatchObject({ok:true,roll:{from:80,to:81}});
   expect(await sql`select roll_id from public.season_winter_pass_rolls where season_id=${season}`).toHaveLength(0);
   expect(await roll(randomUUID())).toMatchObject({ok:false,code:'NO_DICE'});
   expect(await sql`select roll_id from public.season_winter_pass_rolls where season_id=${season}`).toHaveLength(0);
   await sql`insert into public.dice(season_id,profile_id,tier,sides,source) select ${season},${player},'wood',2,'admin' from generate_series(1,7)`;
   vi.stubEnv('WINTER_TACTICALS_ENABLED','true');
   await sql`insert into season_tactical_items (season_id,profile_id,slot,item,copy) values (${season}, ${player}, 1, 'second-chance', 1)`;
   const secondChance = await roll(randomUUID());
   expect(secondChance).toMatchObject({ok:true,roll:{awaiting:'second_chance'}});
   if (!secondChance.ok || !secondChance.roll?.pendingId) throw Error('Нет подтверждённого права на второй шанс');
   expect(await resolveSecondChanceAction({pendingId:secondChance.roll.pendingId,choice:'reroll'})).toMatchObject({ok:true,usedReroll:true});
   expect(await sql`select roll_id from public.season_winter_pass_rolls where season_id=${season}`).toHaveLength(1);
   vi.stubEnv('WINTER_TACTICALS_ENABLED','false');
   const attempts=await Promise.all([roll(key),roll(key),roll(randomUUID()),roll(randomUUID()),roll(randomUUID()),roll(randomUUID())]);
   expect(attempts.filter(x=>x.ok && Boolean(x.roll))).toHaveLength(2);
   expect(attempts.filter(x=>x.ok && !x.roll)).toHaveLength(1);
   expect(attempts.filter(x=>!x.ok && x.code==='WINTER_PASS_EXHAUSTED')).toHaveLength(3);
   expect(await roll(key)).toEqual({ok:true});
   const [counts]=await sql`select
      (select count(*)::int from public.season_winter_pass_rolls where season_id=${season}) as passes,
      (select count(*)::int from public.dice where season_id=${season} and consumed_at is not null) as used,
      (select count(*)::int from public.dice where season_id=${season} and consumed_at is null) as available`;
   expect(counts).toMatchObject({passes:3, used:4, available:4});
 } finally {
   random.mockRestore();
   try {
     await sql.begin(async tx => {
       await tx`delete from public.pending_actions where season_id=${season}`;
       await tx`delete from public.cell_events where season_id=${season}`;
       await tx`delete from public.rolls where season_id=${season}`;
       await tx`delete from public.seasons where id=${season}`;
       await tx`delete from auth.users where id=${player}`;
     });
   } finally {
     await closeDb();
     vi.unstubAllEnvs();
   }
 }
});
