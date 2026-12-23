/** Разовая проверка B14. Только локальная БД и один согласованный матч. */
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {setTimeout as wait} from 'node:timers/promises';
import {db,closeDb} from '../../lib/db';
import {SstatsClient} from '../../lib/bonus2/client';
import {meaningful} from '../../lib/bonus2/apply/stability';
import {normalizeLineupPlayer} from '../../lib/bonus2/performance/normalize';
import {validateLineupPayload} from '../../lib/bonus2/performance/runtime_validation';
import type {PerformancePosition} from '../../lib/bonus2/performance/types';
import manifest from '../../lib/bonus2/apply/approved-identities.json';

const players:Record<string,PerformancePosition>={YDRDxdU6:'MID','23YHG47R':'FWD',OYlVjZg3:'MID',
  '8dwASoxi':'MID',AqOPWN5s:'FWD',KKx4FhJ9:'DEF',dYDkA1lR:'MID',GlTyfr8U:'MID'};
const gameId='1654402';
const team='riaqqurF';
const local='footballrace_regression_b14';
function requireProof(ok:unknown):asserts ok {if(!ok) throw Error('Проверка остановлена');}

async function probe(step:0|6|24) {
  const sql=db();
  requireProof((await sql`select current_database() as name`)[0]?.name===local);
  const [detail]=await sql`select proof,finished from b14_probe where step=0 and status=200`;
  const flash=detail?.proof?.flash;
  if(step) {
    requireProof(detail?.finished && typeof flash==='string' && /^[A-Za-z0-9]{8}$/.test(flash));
    if(step===24) requireProof((await sql`select 1 from b14_probe where step=6 and proof is not null`).length);
  }
  const route=step?'/Ls/GameLineups':'/Games/'+gameId;
  const send:typeof fetch=async(url,init)=>{
    requireProof(url instanceof URL && url.origin==='https://api.sstats.net' && url.pathname===route &&
      url.search===(step?'?id='+flash:'') && init?.redirect==='error');
    // Резервируется до вызова, в том числе при сбое сети. По одному месту на этап.
    const [ticket]=await sql`insert into b14_probe(step) select ${step}::int
      where ${step}::int=0 or exists(select from b14_probe where step=0 and status=200
        and now()>=finished+${step}*interval '1 hour' and now()<finished+${step}*interval '1 hour'+interval '5 minutes')
      on conflict do nothing returning step`;
    requireProof(ticket);
    const r=await fetch(url,init);
    await sql`update b14_probe set status=${r.status} where step=${step}`;
    return r;
  };
  const client=new SstatsClient({cacheDir:join(tmpdir(),'fr-b14-verified'),usePersonalKey:true,
    maxRetries:0,timeoutMs:25000,fetchImpl:send});
  const result=await client.getJson(route,step?{id:flash}:{},{force:true});
  requireProof(result.status===200 && !result.fromCache && result.data?.status==='OK');
  const data=result.data.data;
  requireProof(data && data.partial!==true && data.complete!==false && data.isPartial!==true && data.isComplete!==false);
  let proof:Record<string,string|number>={};
  if (!step) {
    const g=data.game;
    requireProof(String(g?.id)===gameId && g.statusName==='Finished' && /^[A-Za-z0-9]{8}$/.test(g.flashId) &&
      String(g.season?.league?.id)==='206' && Date.parse(g.date)===Date.parse('2026-12-23T17:30:00Z') &&
      String(g.homeTeam?.id)==='645' && g.homeTeam?.flashId===team && g.awayTeam?.flashId &&
      g.awayTeam.flashId!==team && g.homeResult===7 && g.awayResult===0);
    proof={flash:g.flashId,away:g.awayTeam.flashId,gameId};
  } else {
    const sides=data.lineups;
    requireProof(Array.isArray(sides)&&sides.length===2&&sides.every(s=>s.gameId===flash&&
      Array.isArray(s.players)&&validateLineupPayload({data:s.players}).ok));
    const home=sides.find(s=>s.side===1 && s.teamId===team);
    requireProof(home&&sides.some(s=>s.side===2 && s.teamId===detail!.proof.away));
    for (const [id,role] of Object.entries(players)) {
      const match=sides.flatMap(s=>s.players).filter(p=>p.playerId===id);
      const p=match[0],st=p?.statistics;
      if (match.length!==1||!home.players.includes(p)||!st||!Number.isFinite(st.rating)||st.rating<=0||
          !(st.minutesPlayed>0)||(st.lineupPlayerId!=null&&st.lineupPlayerId!==p.id)||
          ['minutesPlayed','goals','assists','saves','tacklesWon','interceptions','clearances','keyPasses',
          'dribblesWon','shotsOnTarget','passesTotal','passesAccurate','goalsConceded','penaltiesSaved']
            .some(k=>st[k]!=null&&(!Number.isSafeInteger(st[k])||st[k]<0))||st.passesAccurate>st.passesTotal) continue;
      const hash=meaningful(normalizeLineupPlayer(p,{provider:'sstats_ls',providerMatchId:flash,teamId:team}),role);
      if(hash) proof[id]=hash;
    }
  }
  const [receipt]=await sql`update b14_probe set finished=clock_timestamp(),proof=${sql.json(proof)}
    where step=${step} returning finished`;
  console.log('B14',step,receipt?.finished,step?Object.keys(proof).length:'FT');
  if(step===24){
    const [first]=await sql`select proof from b14_probe where step=6`;
    console.log('Совпали',Object.entries(proof).filter(([id,h])=>first?.proof[id]===h).length);
  }
}

async function main(){
  requireProof(process.env.NODE_ENV!=='production' && process.env.SSTATS_ENABLED==='false' &&
    process.env.SSTATS_API_KEY?.trim() && !process.env.RENDER);
  process.env.DATABASE_URL='postgresql://postgres@127.0.0.1:55491/'+local;
  process.env.SSTATS_ENABLED='true';
  requireProof(Object.keys(players).every(id=>Object.entries(manifest).some(([k,v])=>
    k.startsWith('club:galatasaray:')&&v[2]===id&&v[3]==='645'&&(!v[4]||v[4]===team))));
  if(process.argv[2]==='detail') return probe(0);
  requireProof(process.argv[2]==='observe');
  for(const step of [6,24] as const){
    const [due]=await db()`select extract(epoch from (finished+${step}*interval '1 hour'-clock_timestamp()))*1000 ms
      from b14_probe where step=0 and proof is not null and not exists(select from b14_probe where step=${step})`;
    if(!due) continue;
    requireProof(Number(due.ms)>-300000);
    await wait(Math.max(0,Number(due.ms))+1000);
    await probe(step);
  }
}
main().catch(()=>{console.error('B14 остановлен. Сверить локальный журнал без повтора.');process.exitCode=1}).finally(closeDb);
