import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { tsImport } from 'tsx/esm/api';
import postgres from 'postgres';

const local = 'postgresql://postgres@127.0.0.1:55491/';
const [,file,worker,port,route,retries] = process.argv;
if (worker === 'worker') {
  assert.match(port,/^\d+$/);
  assert.match(process.env.DATABASE_URL, /^postgresql:\/\/postgres@127\.0\.0\.1:55491\/b95_\d+$/);
  const mod = await tsImport('../../lib/bonus2/client.ts', import.meta.url);
  const { SstatsClient } = mod.default ?? mod;
  const cacheDir = mkdtempSync(join(tmpdir(),'b95-'));
  const client = new SstatsClient({baseUrl:'http://127.0.0.1:'+port, cacheDir, maxRetries:+retries, minIntervalMs:0});
  try {
    const result = await client.getJson(route);
    assert.equal(result.data.ok,true);
    assert.equal((await client.getJson(route)).fromCache,true);
    if (route === '/force') assert.equal((await client.getJson(route, {}, {force:true})).fromCache,false);
    console.log(result.status);
  } catch (e) {
    if (!e.status) throw e;
    assert.equal(client.readCache(client.baseUrl+route),null);
    console.log(e.status);
  } finally { rmSync(cacheDir,{recursive:true}); }
  process.exit(0);
}

const name = 'b95_'+process.pid;
const admin = postgres(local+'postgres');
const sql = postgres(local+name);
const calls = [];
const server = createServer(async (req,res) => {
  const path = req.url.split('?')[0];
  calls.push({path,time:Date.now()});
  if (path === '/crash' && calls.filter(c=>c.path===path).length===1) return;
  if (path === '/same') await sleep(800);
  if (path === '/date' || path === '/long' || (path === '/retry' && calls.filter(c=>c.path===path).length===1)) {
    res.writeHead(429,{'Retry-After':path==='/long'?'120':path==='/date'?new Date(Date.now()+5000).toUTCString():'2'});
  }
  res.end(JSON.stringify({ok:true, partial:path==='/partial'}));
});
function run(path,n=0) {
  const child = spawn(process.execPath,[file,'worker',String(server.address().port),path,String(n)],
    {env:{...process.env,DATABASE_URL:local+name},stdio:['ignore','pipe','inherit']});
  let output = '';
  child.stdout.on('data',c=>output+=c);
  const done = once(child,'exit').then(([code])=>code===0?Number(output):0);
  return {child,done};
}
async function until(check) {
  for(let i=0;i<150;i++) { if(await check()) return; await sleep(100); }
  assert.fail('timeout');
}
await admin.unsafe('create database '+name);
try {
  await sql.unsafe(readFileSync('supabase/migrations/20261223_sstats_reliability.sql','utf8'));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  await assert.rejects(sql`update sstats_budget set rpm=151`,{code:'23514'});
  await sql`update sstats_budget set rpm=20`;
  const group = ['/same?a=1&b=2','/same?b=2&a=1','/same?a=1&b=2'].map(p=>run(p).done);
  await until(()=>calls.length);
  await sql.begin(async tx=>{await tx`select * from sstats_budget for update nowait`});
  assert.deepEqual(await Promise.all(group),[200,200,200]);
  assert.equal(calls.length,1);
  assert.equal(await run('/retry',1).done,200);
  assert.equal(calls.length,3);
  assert.ok(calls[1].time-calls[0].time>=2900 && calls[2].time-calls[1].time>=2900);
  console.log('dedup, quota, retry OK');
  assert.equal(await run('/date').done,429);
  assert.equal(await run('/partial').done,502);
  assert.ok(calls[4].time-calls[3].time>=3900);
  const crash=run('/crash');
  await until(()=>calls.length===6);
  crash.child.kill();
  await crash.done;
  await sql`update sstats_flights set expires=0 where owner is not null`;
  assert.equal(await run('/crash').done,200);
  assert.deepEqual(await Promise.all([run('/a').done,run('/b').done]),[200,200]);
  assert.ok(calls[8].time-calls[7].time>=2900);
  assert.equal(await run('/force').done,200);
  assert.deepEqual(await Promise.all([run('/long',2).done,run('/long',2).done]),[429,429]);
  assert.equal(await run('/blocked').done,429);
  assert.equal(calls.length,12);
  assert.equal((await sql`select cardinality(starts) n from sstats_budget`)[0].n,12);
  console.log('date, partial, crash, cooldown, retry bound OK');
} finally {
  server.close();
  server.closeAllConnections();
  await sql.end();
  await admin.unsafe('drop database '+name+' with (force)');
  await admin.end();
}
