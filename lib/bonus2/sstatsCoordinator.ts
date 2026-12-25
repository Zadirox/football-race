import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { db } from '../db';

export type AttemptInfo = { result:string; http:number|null; encoding:string; elapsedMs:number; bytes:number|null };
type Stats = { attempts?:AttemptInfo[]; requests: number; retries: number; rateLimited: number; errors: number; cacheHits: number };
type Slot = { wait: number; joining?: boolean } | { status: number; body: string | null } | { granted: true };

export function usable(data: any): boolean {
  return !!data && typeof data === 'object' && !("__raw" in data) && !data.error &&
    data.success !== false && data.partial !== true && data.complete !== false &&
    data.isPartial !== true && data.isComplete !== false && data.data !== null && !/^(error|partial|failed)$/i.test(data.status);
}

// Database clock only. Lock order is always budget, then flight.
async function reserve(id: string, owner: string, personal: boolean, timeout: number, refresh: boolean, lane: 'sync'|'observe'|'totw' = 'sync'): Promise<Slot> {
  return db().begin(async sql => {
    const [budget] = await sql`select rpm, starts, cooldown, daily_limit, observe_reserved, b16_reserved, totw_reserved, totw_limit from public.sstats_budget where singleton for update`;
    if (!budget) throw new Error('SStats quota unavailable');
    const [clock] = await sql`select floor(extract(epoch from clock_timestamp())*1000)::bigint as ms`;
    const now = Number(clock!.ms);
    const [flight] = await sql`select * from public.sstats_flights where fingerprint=${id} for update`;
    if (flight && Number(flight.expires) > now && flight.owner !== owner) {
      if (flight.owner) return { wait: 200, joining: true };
      if (!refresh || flight.status !== 200) return { status: Number(flight.status), body: flight.body };
    }
    // B22: owner-authorized tariff limit 150 req/min (DB rpm is the source of truth, capped at 150).
    const rpm = Math.max(1, Math.min(150, Number(budget.rpm) || 150));
    const starts = budget.starts.map(Number).filter((t: number) => t > now - 60000);
    const next = Math.max(Number(budget.cooldown),
      starts.length >= rpm ? starts[starts.length - rpm] + 60000 : 0,
      starts.length ? starts[starts.length - 1] + Math.ceil(60000 / rpm) : 0);
    if (next > now) {
      if (flight?.owner === owner) {
        await sql`update public.sstats_flights set expires=${next + 10000} where fingerprint=${id}`;
      }
      return { wait: next - now };
    }

    // Shared global provider limit with reserved observe slice.
    const reserveForObserve = Math.max(0, Number(budget.observe_reserved ?? 0));
    const effectiveLimit = lane === 'observe' ? Number(budget.daily_limit) : Math.max(0, Number(budget.daily_limit) - reserveForObserve);
    // B22: do not block on stale completed-campaign reserve counters; keep counters as accounting only.
    // B16 observe reserve counter is historical and MUST NOT block new work.
    // B21 TOTW separate cap: totw_limit <= 0 means "no separate cap" (global daily limit applies).
    if (lane === 'totw') {
      const lim = Number(budget.totw_limit ?? 0);
      if (lim > 0 && Number(budget.totw_reserved ?? 0) >= lim) return { status: 429, body: null };
    }
    const charged = await sql`with windowed as (
        select array(select t from unnest(daily_starts) t where t > ${now - 86400000}) recent
        from public.sstats_budget where singleton
      )
      update public.sstats_budget set daily_starts=array_append(recent,${now}::bigint),
        starts=array_append(array(select t from unnest(starts) t where t > ${now - 60000}), ${now}::bigint)
      from windowed where singleton and cardinality(recent)<least(10000,${effectiveLimit}::int) returning singleton`;
    if (!charged.length) return { status: 429, body: null };
    // Keep factual spend counters untouched for stale campaigns; increment only when a real cap is active.
    if (lane === 'totw' && Number(budget.totw_limit ?? 0) > 0) {
      await sql`update public.sstats_budget set totw_reserved=totw_reserved+1 where singleton`;
    }
    await sql`delete from public.sstats_flights where expires <= ${now}`;
    await sql`insert into public.sstats_flights(fingerprint,owner,expires)
      values(${id},${owner},${now + timeout + 10000})
      on conflict(fingerprint) do update set owner=excluded.owner,expires=excluded.expires,status=null,body=null`;
    return { granted: true as const };
  });
}

function retryDelay(header: string | null, attempt: number) {
  const delay = !header ? 0 : /^\d+$/.test(header) ? Number(header)*1000 : Date.parse(header)-Date.now();
  return Math.min(8e15, Math.max(delay || 0, 1000 * 2 ** attempt) + Math.ceil(Math.random()*500));
}

export async function coordinated(url: URL, headers: Record<string,string>, timeout: number,
  retries: number, send: typeof fetch, stats?: Stats, refresh = false, lane: 'sync'|'observe'|'totw' = 'sync') {
  const canonical = new URL(url);
  canonical.searchParams.sort();
  canonical.hash = '';
  const id = createHash('sha256').update((headers.apikey ? 'personal:' : 'public:') + canonical.href).digest('hex');
  const owner = randomUUID();
  const deadline = Date.now() + 90000;
  for (let attempt = 0; ; attempt++) {
    for (;;) {
      const slot = await reserve(id, owner, !!headers.apikey, timeout, refresh, lane);
      if ('status' in slot) {
        if (stats && slot.status === 200) stats.cacheHits++;
        return new Response(slot.body, { status: slot.status, headers: {
          'x-sstats-cache':'hit', 'x-sstats-result':slot.status===429?'local_quota':'cached'
        } });
      }
      if ('granted' in slot) break;
      if (slot.joining) refresh = false;
      if (Date.now() + slot.wait > deadline) return new Response(null, {status:429,headers:{'x-sstats-result':'local_wait_limit'}});
      await sleep(slot.wait + Math.ceil(Math.random()*100));
    }

    if (stats) { stats.requests++; if (attempt) stats.retries++; }
    const start=Date.now();
    let http:number|null=null,encoding='none';
    let status = 503;
    let result='network_error';
    let phase='headers';
    let body: string | null = null;
    let header = null;
    try {
      const response = await send(url, { headers, cache:'no-store', redirect:'error', signal:AbortSignal.timeout(timeout) });
      status = http = response.status;
      const enc=response.headers.get('content-encoding');
      encoding=enc===null?'identity':['br','gzip','deflate'].includes(enc)?enc:'other';
      result = 'provider_http_'+status;
      header = response.headers.get('retry-after');
      if (status === 200) {
        phase='body';
        body = await response.text();
        phase='json';
        if ((headers.apikey && body.includes(headers.apikey)) || !usable(JSON.parse(body))) { status = 502; result='invalid_payload'; }
      } else {
        void response.body?.cancel().catch(() => {});
        if (response.ok) status = 502;
      }
    } catch (err) {
      const timedOut=err instanceof Error && ['AbortError','TimeoutError'].includes(err.name);
      result=phase==='json'?'invalid_json':phase+(timedOut?'_timeout':'_network_error');
      const cause=(err as {cause?:{code?:string}})?.cause?.code;
      if (phase==='body' && cause && ['Z_BUF_ERROR','Z_DATA_ERROR','ERR_PADDING_1','ERR_PADDING_2','ERR_DECOMPRESSION_FAILED'].includes(cause)) result='decompression_error';
      status = 503;
    }
    stats?.attempts?.push({result,http,encoding,elapsedMs:Date.now()-start,bytes:body===null?null:Buffer.byteLength(body)});
    if (status !== 200) {
      body = null;
      if (stats) { stats.errors++; if (status === 429) stats.rateLimited++; }
    }
    const delay = retryDelay(header, attempt);
    const retry = (status === 429 || status >= 500) && attempt < Math.min(5,retries) && Date.now()+delay < deadline;
    const updated = await db().begin(async sql => {
      if (status === 429) {
        await sql`update public.sstats_budget set cooldown=greatest(cooldown,
          ceil(extract(epoch from clock_timestamp())*1000)::bigint + ${delay}::bigint) where singleton`;
      }
      return sql`update public.sstats_flights set owner=${retry ? owner : null},
        status=${status}, body=${body}, expires=ceil(extract(epoch from clock_timestamp())*1000)::bigint
          + ${retry ? delay + 10000 : 5000}::bigint
        where fingerprint=${id} and owner=${owner}
          and expires > extract(epoch from clock_timestamp())*1000 returning fingerprint`;
    });
    if (!updated.length) throw new Error('SStats lease lost');
    if (!retry) return new Response(body, {status,headers:{'x-sstats-result':result}});
    await sleep(delay);
  }
}
