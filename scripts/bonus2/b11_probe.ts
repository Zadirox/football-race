import { SstatsClient } from '../../lib/bonus2/client';
import { db,closeDb } from '../../lib/db';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const dir=join(tmpdir(),'fr-b11-verified');
const leagues=[2,3,848,39,140,78,135,61,203,5];
function numericLimits(x:unknown,prefix=''): Record<string,number> {
  const result:Record<string,number>={};
  if (!x || typeof x!=='object') return result;
  for (const [k,v] of Object.entries(x)) {
    if (!/^[a-zA-Z_]{1,42}$/.test(k) || /token|key|secret|user|email|login|password/i.test(k)) continue;
    const path=prefix+k;
    if (/limit|remain|quota|request|minute|daily|month|used|left/i.test(path) && typeof v==='number') result[path]=v;
    else if (typeof v==='object') Object.assign(result,numericLimits(v,path+'.'));
  }
  return result;
}

async function run() {
  const [op,arg,from,to]=process.argv.slice(2);
  if (!process.env.SSTATS_API_KEY?.trim() || process.env.SSTATS_ENABLED!=='false' || process.env.NODE_ENV==='production') throw Error();
  process.env.DATABASE_URL='postgresql://postgres@127.0.0.1:55491/footballrace_regression_b91';
  process.env.SSTATS_ENABLED='true';
  const sql=db();
  await sql`create table if not exists b11_calls (
    n integer primary key check(n between 1 and 24), endpoint text, attempted timestamptz default clock_timestamp(),
    status integer, limits jsonb)`;
  const send:typeof fetch=async (url,init)=>{
    if (!(url instanceof URL) || url.origin!=='https://api.sstats.net' || init?.redirect!=='error') throw Error();
    const n=await sql.begin(async tx=>{
      await tx`lock table b11_calls in exclusive mode`;
      const [r]=await tx`insert into b11_calls(n,endpoint) select coalesce(max(n),0)+1,${url.pathname} from b11_calls returning n`;
      return r!.n;
    });
    let res:Response;
    try { res=await fetch(url,init); }
    catch(e) {
      const code=(e as {cause?:{code?:string}}).cause?.code;
      console.log('attempt',n,'network',code && /^[A-Z_0-9]+$/.test(code)?code:'failed');
      throw Error();
    }
    const limits=numericLimits(Object.fromEntries([...res.headers].filter(([k])=>/limit|quota/i.test(k)).map(([k,v])=>[k.replaceAll('-','_'),Number(v)])));
    console.log('attempt',n,url.pathname,res.status,limits);
    await sql`update b11_calls set status=${res.status},limits=${sql.json(limits)} where n=${n}`;
    if (url.pathname==='/Account/Info' && res.ok) {
      const fields=numericLimits(await res.json());
      return Response.json({status:'OK',data:{...fields,...limits}});
    }
    return res;
  };
  const client=new SstatsClient({cacheDir:dir,usePersonalKey:true,maxRetries:0,minIntervalMs:6100,timeoutMs:30000,fetchImpl:send});
  if (op==='account') {
    const r=await client.getJson('/Account/Info');
    console.log(r.data.data);
  } else if (op==='list' && arg && from && to && [from,to].every(s=>/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s))) {
    for (const league of arg.split(',').map(Number)) {
      if (!leagues.includes(league)) throw Error();
      const r=await client.getJson('/Games/list',{LeagueId:league,Year:2026,From:from,To:to,Limit:200});
      console.log(league,r.data.data.filter((g:any)=>g.statusName==='Finished' && g.flashId).length);
    }
  } else if (op==='lineup' && arg) {
    for(const id of arg.split(',')) {
      if(!/^[a-zA-Z0-9]{8}$/.test(id)) throw Error();
      const r=await client.getJson('/Ls/GameLineups',{id},{force:from==='refresh'});
      console.log(id,r.data.data.lineups.length);
    }
  } else if (op==='detail' && arg && /^[0-9]+$/.test(arg)) {
    const r=await client.getJson('/Games/'+arg,{},{force:from==='refresh'});
    console.log('detail',r.status);
  } else throw Error();
}
run().catch(e=>{console.error('Validation stopped',Number(e.status)||0);process.exitCode=1}).finally(closeDb);
