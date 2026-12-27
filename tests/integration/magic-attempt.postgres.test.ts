import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import postgres from 'postgres';
import { expect, test, vi } from 'vitest';
import { closeDb, db } from '@/lib/db';
import {
  beginGrinchTrialAction, beginMagicTrialAction, playMagicTrialAction, voidMagicInterruptedDemoAction,
  beginMagicCoreTrialAction, playMagicCoreTrialAction, getMagicCoreChanceStatusAction,
} from '@/lib/actions/winter-trials';
import { WINTER_TRIAL_VERSION, WINTER_TRIAL_IDS, WINTER_TRIAL_COOLDOWN_MS } from '@/lib/game/winter-trials';
import { createMagicState } from '@/lib/repo/trials/magic';
import { MAGIC_CORE_RULES_VERSION, MAGIC_CORE_MAX_PLAY_MS, createMagicCoreState, advanceMagicCoreState, viewMagicCoreState, type MagicCoreState, type MagicCoreAction } from '@/lib/repo/trials/magic-core';
import { readTrialCooldown } from '@/lib/repo/trials/cooldown';
import { MAGIC_CORE_ATTEMPT_VERSION } from '@/lib/repo/trials/magic-core-chances';
import { beginTrialAttempt } from '@/lib/repo/trials/attempt';

const login = vi.hoisted(() => ({ profileId: '', role: 'player', delayMs: 0 }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/auth/session', () => ({
  getViewer: async () => {
    if(login.delayMs) await new Promise(resolve=>setTimeout(resolve, login.delayMs));
    return { profileId: login.profileId, nickname: 'Winter tester', role: login.role };
  },
}));

const connection = process.env.WINTER_CAPITAL_TEST_DB;
const local = connection ? new URL(connection) : null;
const safeDb = local?.hostname === '127.0.0.1' && local.pathname.startsWith('/footballrace_regression');

async function player(id: string) {
  const sql = db();
  await sql.begin(async (tx) => {
    await tx`insert into auth.users (id) values (${id})`;
    await tx`insert into profiles (id, nickname) values (${id},${'MC-' + id.slice(0,8)})`;
    await tx`insert into winter_trial_discoveries (profile_id, trial_id) values (${id}, 'magic'), (${id}, 'grinch')`;
  });
}
async function legacy(id: string, trial: string, status: 'active' | 'won' | 'lost', credited = false) {
  const sql = db();
  const attempt = randomUUID();
  await sql`
    insert into winter_trial_attempts (id, profile_id, trial_id, rules_version, seed, started_at, play_at, expires_at, finished_at, status, game_state)
    values (${attempt},${id},${trial},${WINTER_TRIAL_VERSION},'legacy',now()-interval '10 seconds',now()-interval '7 seconds',
      now()+interval '1 minute',case when ${status}='active' then null else now() end,${status},${sql.json(createMagicState('legacy'))})
  `;
  if(credited) await sql`
    insert into winter_trial_wins (profile_id,trial_id,attempt_id,won_at)
    select profile_id,trial_id,id,finished_at from winter_trial_attempts where id=${attempt}
  `;
  return attempt;
}

function configure() {
  vi.stubEnv('DATABASE_URL', connection);
  vi.stubEnv('WINTER_TRIALS_ENABLED','true');
  vi.stubEnv('WINTER_NEW_YEAR_2027_ENABLED','true');
  login.role = 'player'; login.delayMs = 0;
}
async function cleanup(players: string[]) {
  const sql = db();
  try { await sql`delete from auth.users where id in ${sql(players)}`; }
  finally { await closeDb(); vi.unstubAllEnvs(); }
}

function getAttempt(response: Awaited<ReturnType<typeof beginMagicCoreTrialAction>>) {
  if(!response.ok || !('attemptId' in response.data)) throw Error('Expected Magic Core attempt');
  return response.data.attemptId;
}

async function currentBeat(id: string) {
  const sql = db();
  const [stored] = await sql<{game_state: MagicCoreState}[]>`select game_state from winter_trial_attempts where id=${id}`;
  if(!stored) throw Error('Missing private state');
  const state = stored.game_state;
  const view = viewMagicCoreState(state, 0, state.slotStart);
  if(view.phase!=='core') throw Error('Missing core beat');
  const action: MagicCoreAction = view.kind === 'parry' ? {slot:view.slot,type:'parry'} : {slot:view.slot,type:'hit',ring:view.targetRing};
  return {state,view,action};
}

async function shiftTestClock(id: string, elapsed: number) {
  // Исключительно тестовая БД: двигаем начало попытки для проверки серверных
  // границ без десятков реальных секунд. Само действие не передаёт время.
  await db()`
    update winter_trial_attempts
       set started_at=clock_timestamp()-(${elapsed+3000}*interval '1 millisecond'),
           play_at=clock_timestamp()-(${elapsed}*interval '1 millisecond'),
           expires_at=clock_timestamp()+(${MAGIC_CORE_MAX_PLAY_MS-elapsed}*interval '1 millisecond')
     where id=${id}
  `;
}

test.skipIf(!safeDb)('ART-11 legacy incomplete attempt voided without penalty, old client fenced, concurrent start/resume and cooldown', async () => {
  configure();
  const first=randomUUID(), second=randomUUID();
  const sql=db();
  try {
    await player(first); await player(second);
    const old=await legacy(first,'magic','active');
    login.profileId=first;
    expect(await readTrialCooldown(sql,first,'magic')).toBeNull();
    expect(await beginMagicTrialAction()).toMatchObject({ok:false,code:'CONFLICT'});
    expect(await playMagicTrialAction({attemptId:old,action:{round:0,position:0,rune:0}})).toMatchObject({ok:false,code:'CONFLICT'});
    expect(await voidMagicInterruptedDemoAction({attemptId:old})).toMatchObject({ok:false,code:'CONFLICT'});
    const [a,b]=await Promise.all([beginMagicCoreTrialAction(),beginMagicCoreTrialAction()]);
    const attemptId=getAttempt(a);
    expect(getAttempt(b)).toBe(attemptId);
    expect(a).toMatchObject({ok:true,data:{trial:{phase:'countdown'}}});
    const rows=await sql<{id:string;status:string;rules_version:string}[]>`
      select id,status,rules_version from winter_trial_attempts where profile_id=${first} and trial_id='magic' order by started_at
    `;
    expect(rows).toEqual([
      {id:old,status:'voided',rules_version:WINTER_TRIAL_VERSION},
      {id:attemptId,status:'active',rules_version:MAGIC_CORE_ATTEMPT_VERSION},
    ]);
    expect(await playMagicCoreTrialAction({attemptId:old})).toMatchObject({ok:false,code:'CONFLICT'});
    expect(await readTrialCooldown(sql,first,'magic')).toBeNull();
    login.profileId=second;
    expect(await playMagicCoreTrialAction({attemptId})).toMatchObject({ok:false,code:'NOT_FOUND'});
    login.profileId=first;
    login.role='spectator';
    expect(await playMagicCoreTrialAction({attemptId})).toMatchObject({ok:false,code:'FORBIDDEN'});
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:false,code:'FORBIDDEN'});
    login.role='player';
    const beat=await currentBeat(attemptId);
    expect(await playMagicCoreTrialAction({attemptId,action:{...beat.action,clientTime:beat.view.hitAt}})).toMatchObject({ok:false,code:'INVALID_INPUT'});
    expect(await playMagicCoreTrialAction({attemptId,won:true})).toMatchObject({ok:false,code:'INVALID_INPUT'});
    await shiftTestClock(attemptId,beat.view.hitAt);
    login.delayMs = 600;
    const delayed = await playMagicCoreTrialAction({attemptId,action:beat.action});
    expect(delayed).toMatchObject({ok:true,data:{trial:{phase:'core',slot:0,hits:1,errors:0,slotResolved:true}}});
    if(!delayed.ok) throw Error('Expected delayed auth success');
    expect(delayed.data.processingMs).toBeGreaterThanOrEqual(600);
    login.delayMs = 0;
    const repeats=await Promise.all(Array.from({length:6},()=>playMagicCoreTrialAction({attemptId,action:beat.action})));
    for(const result of repeats) expect(result).toMatchObject({ok:true,data:{trial:{phase:'core',slot:0,hits:1,errors:0,slotResolved:true}}});
    const spam = await Promise.all(Array.from({length:24},()=>playMagicCoreTrialAction({attemptId,action:beat.action})));
    expect(spam.some(x=>!x.ok && x.code==='CONFLICT_RETRY')).toBe(true);
    for(const result of spam.filter(x=>x.ok)) expect(result).toMatchObject({ok:true,data:{trial:{phase:'core',slot:0,hits:1,errors:0,slotResolved:true}}});
    expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{attemptId,trial:{phase:'core',hits:1}}});
    // Forged phase/slot is ignored; the next real beat remains untouched.
    await shiftTestClock(attemptId,beat.view.slotEndAt+10);
    expect(await playMagicCoreTrialAction({attemptId,action:{...beat.action,slot:64}}))
      .toMatchObject({ok:true,data:{trial:{phase:'core',slot:1,hits:1,slotResolved:false}}});
    await shiftTestClock(attemptId,40_000);
    expect(await readTrialCooldown(sql,first,'magic')).toBeNull();
    expect(await playMagicCoreTrialAction({attemptId})).toMatchObject({ok:true,data:{trial:{phase:'done',result:{won:false}},chances:{remaining:2,availableAt:null}}});
    expect(await playMagicCoreTrialAction({attemptId})).toMatchObject({ok:true,data:{trial:{phase:'done',result:{won:false}},chances:{remaining:2,availableAt:null}}});
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:2,active:false}});
    expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{trial:{phase:'countdown'},chances:{remaining:2,active:true,availableAt:null}}});
    expect(await beginGrinchTrialAction()).toMatchObject({ok:true,data:{trial:{phase:'countdown'}}});
    expect(await sql`select * from winter_trial_wins where profile_id=${first}`).toHaveLength(0);
    expect(await sql`select * from achievement_grants where profile_id=${first}`).toHaveLength(0);
  } finally { await cleanup([first,second]); }
}, 30_000);

test.skipIf(!safeDb).each([1,2,3])('ART-11.1 7/8 → 8/8 victory on chance %i, atomic rewards and finish retries; legacy won preserved', async (chance) => {
  configure();
  const winner=randomUUID(), legacyWinner=randomUUID(), orphan=randomUUID();
  const sql=db();
  const [originalCampaign] = await sql<{enabled:boolean}[]>`select enabled from new_year_campaign_config where campaign_id='ny2027'`;
  try {
    await player(winner);await player(legacyWinner);await player(orphan);
    await sql`insert into new_year_campaign_config(campaign_id,enabled) values ('ny2027',true)
      on conflict(campaign_id) do update set enabled=true`;
    for(const id of WINTER_TRIAL_IDS) if(id!=='magic') await legacy(winner,id,'won',true);
    for(const id of WINTER_TRIAL_IDS) await legacy(legacyWinner,id,'won',true);
    login.profileId=legacyWinner;
    const oldMagic = await sql`select id, finished_at, game_state from winter_trial_attempts where profile_id=${legacyWinner} and trial_id='magic'`;
    expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{secretHunterProgress:8,trial:{phase:'completed'}}});
    const existing = await sql`select id, finished_at, game_state from winter_trial_attempts where profile_id=${legacyWinner} and trial_id='magic'`;
    expect(existing).toEqual(oldMagic);
    expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{secretHunterProgress:8,trial:{phase:'completed'}}});
    expect(await sql`select * from achievement_grants where profile_id=${legacyWinner} and achievement_id='secret_hunter' and tier='diamond'`).toHaveLength(1);
    expect(await sql`select * from new_year_campaign_foundations where profile_id=${legacyWinner} and foundation_key='secret_hunter'`).toHaveLength(1);
    expect(await sql`select * from triumph_chests where profile_id=${legacyWinner} and source_kind='santa_gift'`).toHaveLength(1);
    login.profileId=orphan;
    await legacy(orphan,'magic','won',false);
    expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{secretHunterProgress:1,trial:{phase:'completed'}}});
    expect(await sql`select * from winter_trial_wins where profile_id=${orphan} and trial_id='magic'`).toHaveLength(1);
    // HOTFIX 047.9: 8/8 right is independent of both campaign gates.
    vi.stubEnv('WINTER_NEW_YEAR_2027_ENABLED','false');
    await sql`update new_year_campaign_config set enabled=false where campaign_id='ny2027'`;
    login.profileId=winner;
    for(let lost=0;lost<chance-1;lost++) {
      const bad=getAttempt(await beginMagicCoreTrialAction());
      await shiftTestClock(bad,40_000);
      expect(await playMagicCoreTrialAction({attemptId:bad})).toMatchObject({ok:true,data:{trial:{phase:'done',result:{won:false}},chances:{remaining:2-lost,availableAt:null}}});
    }
    const start=await beginMagicCoreTrialAction();
    expect(start).toMatchObject({ok:true,data:{chances:{remaining:4-chance,active:true}}});
    const id=getAttempt(start);
    let lastAction: MagicCoreAction | undefined;
    for(let i=0;i<18;i++) {
      const beat=await currentBeat(id);
      // Clock is shifted only in local DB fixture, exactly to each authoritative target.
      await shiftTestClock(id,beat.view.hitAt);
      const result=await playMagicCoreTrialAction({attemptId:id,action:beat.action});
      if(i<17) {
        expect(result).toMatchObject({ok:true,data:{trial:{phase:'core',slotResolved:true}}});
        await shiftTestClock(id,beat.view.slotEndAt+5);
        expect(await playMagicCoreTrialAction({attemptId:id})).toMatchObject({ok:true,data:{trial:{phase:'core',slot:i+1}}});
      } else {
        expect(result).toMatchObject({ok:true,data:{secretHunterProgress:8,trial:{phase:'done',result:{won:true,perfect:true}},secretHunterRewardUnlocked:true}});
        lastAction=beat.action;
      }
    }
    for(let i=0;i<3;i++) expect(await playMagicCoreTrialAction({attemptId:id,action:lastAction})).toMatchObject({ok:true,data:{secretHunterProgress:8,trial:{phase:'done',result:{won:true}}}});
    expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{secretHunterProgress:8,trial:{phase:'completed'}}});
    expect(await sql`select * from winter_trial_wins where profile_id=${winner}`).toHaveLength(8);
    expect(await sql`select * from winter_trial_attempts where profile_id=${winner} and trial_id='magic'`).toHaveLength(chance);
    expect(await sql`select * from achievement_grants where profile_id=${winner} and achievement_id='secret_hunter' and tier='diamond'`).toHaveLength(1);
    expect(await sql`select * from new_year_campaign_foundations where profile_id=${winner} and foundation_key='secret_hunter'`).toHaveLength(1);
    expect(await sql`select * from triumph_chests where profile_id=${winner} and source_kind='santa_gift'`).toHaveLength(1);
  } finally {
    try {
      if(originalCampaign) await sql`update new_year_campaign_config set enabled=${originalCampaign.enabled} where campaign_id='ny2027'`;
    } finally { await cleanup([winner,legacyWinner,orphan]); }
  }
}, 30_000);

test.skipIf(!safeDb)('ART-11 migration idempotent and only legacy unfinished magic retired; other trial and confirmed win untouched', async () => {
  configure();
  const id=randomUUID(), won=randomUUID();
  const sql=db();
  try {
    await player(id);await player(won);
    const pending=await legacy(id,'magic','active'), grinch=await legacy(id,'grinch','active'), completed=await legacy(won,'magic','won',true);
    const script=readFileSync('supabase/migrations/20270101_art11_magic_core.sql','utf8');
    const migrator=postgres(connection!,{max:1,onnotice(){}});
    try { await migrator.unsafe(script); await migrator.unsafe(script); } finally { await migrator.end(); }
    const rows=await sql<{id:string;status:string}[]>`select id,status from winter_trial_attempts where id in(${pending},${grinch},${completed})`;
    expect(rows.find(x=>x.id===pending)?.status).toBe('voided');
    expect(rows.find(x=>x.id===grinch)?.status).toBe('active');
    expect(rows.find(x=>x.id===completed)?.status).toBe('won');
    expect(await sql`select * from winter_trial_wins where profile_id=${won}`).toHaveLength(1);
    expect(await readTrialCooldown(sql,id,'magic')).toBeNull();
  } finally { await cleanup([id,won]); }
},30_000);

test.skipIf(!safeDb)('ART-11.1 rollback preserves active core timer/state and all wins', async () => {
  configure();
  const id=randomUUID(), won=randomUUID();
  const sql=db();
  try {
    await player(id); await player(won);
    login.profileId=id;
    const failed=getAttempt(await beginMagicCoreTrialAction());
    await shiftTestClock(failed,40_000);
    expect(await playMagicCoreTrialAction({attemptId:failed})).toMatchObject({ok:true,data:{chances:{remaining:2}}});
    const pending=getAttempt(await beginMagicCoreTrialAction());
    const completed=await legacy(won,'magic','won',true);
    await sql`update winter_trial_attempts set rules_version=${MAGIC_CORE_ATTEMPT_VERSION} where id=${completed}`;
    const before=await sql`select started_at,play_at,game_state,status from winter_trial_attempts where id=${pending}`;
    const script=readFileSync('docs/art-11.1/ROLLBACK_TRIPLE_CHANCE.sql','utf8');
    const migrator=postgres(connection!,{max:1,onnotice(){}});
    try { await migrator.unsafe(script); await migrator.unsafe(script); } finally { await migrator.end(); }
    const rows=await sql<{id:string;status:string;rules_version:string}[]>`select id,status,rules_version from winter_trial_attempts where id in(${pending},${completed})`;
    expect(rows.find(x=>x.id===pending)).toEqual({id:pending,status:'active',rules_version:MAGIC_CORE_RULES_VERSION});
    expect(rows.find(x=>x.id===completed)).toEqual({id:completed,status:'won',rules_version:MAGIC_CORE_ATTEMPT_VERSION});
    expect(await sql`select started_at,play_at,game_state,status from winter_trial_attempts where id=${pending}`).toEqual(before);
    expect(await sql`select * from winter_trial_wins where profile_id=${won} and trial_id='magic'`).toHaveLength(1);
    // Previous ART-11.0 engine and attempt contract.
    const oldEngine={id:'magic' as const,maxPlayMs:MAGIC_CORE_MAX_PLAY_MS,rulesVersion:MAGIC_CORE_RULES_VERSION,retirePriorActive:true,
      createState:createMagicCoreState,advance:advanceMagicCoreState,view:viewMagicCoreState};
    const reopened=await sql.begin(tx=>beginTrialAttempt(oldEngine,tx,id));
    expect(reopened).toMatchObject({attemptId:pending,trial:{phase:'countdown'}});
    // Re-applying 1.1 upgrade resumes exact ID and keeps the cycle.
    const upgrade=readFileSync('supabase/migrations/20270102_art11_1_magic_triple_chance.sql','utf8');
    const upgrader=postgres(connection!,{max:1,onnotice(){}});
    try { await upgrader.unsafe(upgrade); await upgrader.unsafe(upgrade); } finally { await upgrader.end(); }
    expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{attemptId:pending,chances:{remaining:2,active:true}}});
  } finally { await cleanup([id,won]); }
}, 30_000);

test.skipIf(!safeDb)('ART-11.1 cycles: 3→2→1→0, historical losses ignored, exact four hours, no bypass from duplicates or F5', async () => {
  configure(); const id=randomUUID(), second=randomUUID(); const sql=db();
  try {
    await player(id);await player(second); login.profileId=id;
    // Historical loss of the rune game and previous core version is not a debit.
    const priorRune=await legacy(id,'magic','lost');
    const priorCore=await legacy(id,'magic','lost');
    await sql`update winter_trial_attempts set rules_version=${MAGIC_CORE_RULES_VERSION} where id=${priorCore}`;
    expect(await readTrialCooldown(sql,id,'magic')).toBeNull();
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:3,max:3,active:false,availableAt:null}});
    expect(await sql`select * from winter_magic_attempt_cycles where profile_id=${id}`).toHaveLength(0);
    const attempts: string[]=[];
    for(let i=0;i<3;i++) {
      const begin=await beginMagicCoreTrialAction(); const attemptId=getAttempt(begin);attempts.push(attemptId);
      expect(begin).toMatchObject({ok:true,data:{chances:{remaining:3-i,active:true,availableAt:null}}});
      const [a,b]=await Promise.all([beginMagicCoreTrialAction(),beginMagicCoreTrialAction()]);
      expect(getAttempt(a)).toBe(attemptId); expect(getAttempt(b)).toBe(attemptId);
      expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:3-i,active:true,activeAttemptId:attemptId}});
      // Closing/F5 cannot discard the active attempt. Status must actually seal loss;
      // read-only legacy cooldown endpoint must project the third loss alone.
      await shiftTestClock(attemptId,40_000);
      const advisory=await readTrialCooldown(sql,id,'magic');
      if(i<2) expect(advisory).toBeNull(); else expect(advisory).not.toBeNull();
      const resolved=await Promise.all([getMagicCoreChanceStatusAction(),playMagicCoreTrialAction({attemptId}),playMagicCoreTrialAction({attemptId})]);
      expect(resolved[0]).toMatchObject({ok:true,data:{remaining:2-i,active:false,activeAttemptId:null}});
      for(const result of resolved.slice(1)) expect(result).toMatchObject({ok:true,data:{trial:{phase:'done',result:{won:false}},chances:{remaining:2-i,active:false}}});
      const [cycle]=await sql<{losses:number;cooldown_until:Date|null}[]>`select losses,cooldown_until from winter_magic_attempt_cycles where profile_id=${id}`;
      expect(cycle?.losses).toBe(i+1);
      const [lost]=await sql<{status:string;finished_at:Date}[]>`select status,finished_at from winter_trial_attempts where id=${attemptId}`;
      expect(lost?.status).toBe('lost');
      if(i<2) expect(cycle?.cooldown_until).toBeNull();
      else {
        expect(cycle!.cooldown_until!.getTime()-lost!.finished_at.getTime()).toBe(WINTER_TRIAL_COOLDOWN_MS);
        expect(advisory!.availableAt).toBe(cycle!.cooldown_until!.getTime());
        expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{trial:{phase:'cooldown',availableAt:advisory!.availableAt},chances:{remaining:0,active:false,availableAt:advisory!.availableAt}}});
      }
    }
    expect(await sql`select id from winter_trial_attempts where profile_id=${id} and rules_version=${MAGIC_CORE_ATTEMPT_VERSION}`).toHaveLength(3);
    expect(await sql`select id from winter_trial_attempts where id in (${priorRune},${priorCore}) and status='lost'`).toHaveLength(2);
    expect(await sql`select * from winter_trial_wins where profile_id=${id}`).toHaveLength(0);
    // Controlled DB clock boundary, never alter client timestamps.
    await sql`update winter_magic_attempt_cycles set cooldown_until=clock_timestamp()+interval '1 second' where profile_id=${id}`;
    const before=await getMagicCoreChanceStatusAction();
    expect(before).toMatchObject({ok:true,data:{remaining:0}});
    if(!before.ok || before.data.availableAt===null) throw Error('Expected cooldown');
    expect(before.data.availableAt-before.data.serverTime).toBeGreaterThan(0);
    expect(before.data.availableAt-before.data.serverTime).toBeLessThanOrEqual(1000);
    const blocked=await beginMagicCoreTrialAction();
    expect(blocked).toMatchObject({ok:true,data:{trial:{phase:'cooldown',availableAt:before.data.availableAt},chances:{remaining:0,active:false}}});
    if(!blocked.ok || blocked.data.chances.availableAt===null) throw Error('Expected blocked start');
    expect(blocked.data.chances.availableAt-blocked.data.serverTime).toBeGreaterThan(0);
    expect(blocked.data.chances.availableAt-blocked.data.serverTime).toBeLessThanOrEqual(1000);
    await sql`update winter_magic_attempt_cycles set cooldown_until=clock_timestamp() where profile_id=${id}`;
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:3,active:false,availableAt:null}});
    expect(await readTrialCooldown(sql,id,'magic')).toBeNull();
    const restarted=getAttempt(await beginMagicCoreTrialAction());
    expect(restarted).not.toBe(attempts[2]);
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:3,active:true}});
    // A very old terminal retry cannot debit the fresh cycle.
    expect(await playMagicCoreTrialAction({attemptId:attempts[0]})).toMatchObject({ok:true,data:{chances:{remaining:3,active:true}}});
    await shiftTestClock(restarted,40_000);
    expect(await playMagicCoreTrialAction({attemptId:restarted})).toMatchObject({ok:true,data:{chances:{remaining:2}}});
    for(let i=0;i<2;i++) {
      const current=getAttempt(await beginMagicCoreTrialAction());
      await shiftTestClock(current,40_000);
      const lost=await playMagicCoreTrialAction({attemptId:current});
      expect(lost).toMatchObject({ok:true,data:{chances:{remaining:1-i,active:false}}});
    }
    const [repeated]=await sql<{losses:number;cooldown_until:Date|null}[]>`select losses,cooldown_until from winter_magic_attempt_cycles where profile_id=${id}`;
    expect(repeated?.losses).toBe(3);expect(repeated?.cooldown_until).not.toBeNull();
    expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{trial:{phase:'cooldown'},chances:{remaining:0}}});
    // Another account starts with a separate three chances.
    login.profileId=second;
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:3,active:false}});
    expect(await playMagicCoreTrialAction({attemptId:restarted})).toMatchObject({ok:false,code:'NOT_FOUND'});
  } finally { await cleanup([id,second]); }
}, 30_000);

test.skipIf(!safeDb)('ART-11.0 running core is adopted without reset; trusted technical void never debits', async () => {
  configure();const id=randomUUID();const sql=db();
  try {
    await player(id);login.profileId=id;
    const oldEngine={id:'magic' as const,maxPlayMs:MAGIC_CORE_MAX_PLAY_MS,rulesVersion:MAGIC_CORE_RULES_VERSION,retirePriorActive:true,
      createState:createMagicCoreState,advance:advanceMagicCoreState,view:viewMagicCoreState};
    const old=await sql.begin(tx=>beginTrialAttempt(oldEngine,tx,id));
    if(!('attemptId' in old)) throw Error('Expected old core attempt');
    const pending=old.attemptId;
    const before=await sql`select play_at,game_state from winter_trial_attempts where id=${pending}`;
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:3,active:true}});
    expect(await beginMagicCoreTrialAction()).toMatchObject({ok:true,data:{attemptId:pending,chances:{remaining:3,active:true}}});
    expect(await sql`select play_at,game_state from winter_trial_attempts where id=${pending}`).toEqual(before);
    // Trusted administrative void in disposable PG fixture. The client cannot request it.
    await sql`update winter_trial_attempts set status='voided',finished_at=greatest(play_at,clock_timestamp()) where id=${pending}`;
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:3,active:false}});
    expect(await playMagicCoreTrialAction({attemptId:pending})).toMatchObject({ok:false,code:'CONFLICT'});
    const next=getAttempt(await beginMagicCoreTrialAction());expect(next).not.toBe(pending);
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:3,active:true,activeAttemptId:next}});
    await shiftTestClock(next,40_000);
    expect(await playMagicCoreTrialAction({attemptId:next})).toMatchObject({ok:true,data:{chances:{remaining:2,active:false}}});
    const technical=getAttempt(await beginMagicCoreTrialAction());
    await sql`update winter_trial_attempts set status='voided',finished_at=greatest(play_at,clock_timestamp()) where id=${technical}`;
    expect(await getMagicCoreChanceStatusAction()).toMatchObject({ok:true,data:{remaining:2,active:false,availableAt:null}});
  } finally { await cleanup([id]); }
},30_000);
