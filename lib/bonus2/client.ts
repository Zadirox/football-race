/**
 * B2 SSTATS client (isolated). Rate limit + exponential backoff + jitter + Retry-After.
 * Изолированный клиент. Персональный ключ только в заголовке при явном выборе.
 */
import { coordinated, usable, type AttemptInfo } from './sstatsCoordinator';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type FetchLike = typeof fetch;

export type ClientOptions = {
  baseUrl?: string;
  usePersonalKey?: boolean;
  cacheDir: string;
  minIntervalMs?: number;
  maxRetries?: number;
  timeoutMs?: number;
  fetchImpl?: FetchLike;
  lane?: 'sync' | 'observe' | 'totw' | 'live' | 'recovery';
};

function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }

function safeName(s: string) {
  return s.replace(/https?:\/\//g, '').replace(/[^a-zA-Z0-9._=+-]+/g, '_').slice(0, 180);
}

export class SstatsClient {
  baseUrl: string;
  cacheDir: string;
  minIntervalMs: number;
  maxRetries: number;
  timeoutMs: number;
  fetchImpl: FetchLike;
  private readonly usePersonalKey: boolean;
  private readonly lane: 'sync' | 'observe' | 'totw' | 'live' | 'recovery';
  private lastAt = 0;
  stats = { attempts:[] as AttemptInfo[], requests: 0, cacheHits: 0, retries: 0, rateLimited: 0, errors: 0,
    diag: { byEndpoint: {} as Record<string, number>, byResult: {} as Record<string, number>, byLane: {} as Record<string, number> } };

  constructor(opts: ClientOptions) {
    // Только серверное наблюдение. Прочие источники остаются на прежних адресах.
    const useMirror = (opts.lane==='observe' || opts.lane==='live') && opts.usePersonalKey && process.env.RENDER==='true';
    this.baseUrl = opts.baseUrl ?? (useMirror ? 'https://eu.api.sstats.net' : 'https://api.sstats.net');
    this.usePersonalKey = opts.usePersonalKey === true;
    this.lane = opts.lane ?? 'sync';
    this.cacheDir = opts.cacheDir;
    this.minIntervalMs = opts.minIntervalMs ?? 1400;
    this.maxRetries = opts.maxRetries ?? 5;
    this.timeoutMs = opts.timeoutMs ?? 20_000;
    this.fetchImpl = opts.fetchImpl ?? fetch;
    fs.mkdirSync(this.cacheDir, { recursive: true });
  }

  cachePath(key: string) {
    return path.join(this.cacheDir, safeName(key) + '.json');
  }

  readCache(key: string): any | null {
    const p = this.cachePath(key);
    if (!fs.existsSync(p)) return null;
    try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
  }

  writeCache(key: string, value: any) {
    const p = this.cachePath(key);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const temp = p + '.' + randomUUID();
    fs.writeFileSync(temp, JSON.stringify(value, null, 2));
    fs.renameSync(temp, p);
  }

  async getJson<T = any>(pathname: string, params: Record<string, string | number | undefined | null> = {}, opts: { cacheTtlMs?: number; force?: boolean; cacheKey?: string } = {}): Promise<{ data: T; status: number; fromCache: boolean; url: string }> {
    const url = new URL(this.baseUrl + pathname);
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === '') continue;
      url.searchParams.set(k, String(v));
    }
    if (url.username || url.password || Array.from(url.searchParams.keys()).some(k => /^api[_-]?key$/i.test(k))) {
      throw new Error('SStats credentials must use headers');
    }
    const key = opts.cacheKey ?? url.toString();
    if (!opts.force) {
      const cached = this.readCache(key);
      if (cached && cached.__cache?.url === url.href && cached.__cache.status === 200 && usable(cached.data)) {
        const age = Date.now() - new Date(cached.__cache.fetchedAt).getTime();
        const ttl = opts.cacheTtlMs ?? 24 * 3600 * 1000;
        if (age >= 0 && age <= ttl) {
          this.stats.cacheHits++;
          return { data: cached.data as T, status: 200, fromCache: true, url: url.toString() };
        }
      }
    }

    const headers: Record<string, string> = { accept: 'application/json' };
    if (this.usePersonalKey) {
      const mirror = (this.lane==='observe' || this.lane==='live') && process.env.RENDER==='true' &&
        url.origin==='https://eu.api.sstats.net' && url.pathname==='/Ls/GameLineups';
      if ((!mirror && url.origin !== 'https://api.sstats.net') || process.env.SSTATS_ENABLED !== 'true') {
        throw new Error('Запрос с персональным ключом SStats не разрешён');
      }
      const keyFromEnv = process.env.SSTATS_API_KEY?.trim();
      if (!keyFromEnv) throw new Error('Не задан SSTATS_API_KEY');
      if ((this.lane==='observe' || this.lane==='live')) headers['accept-encoding']='br, gzip';
      headers.apikey = keyFromEnv;
    }

    const wait = this.minIntervalMs - (Date.now() - this.lastAt);
    if (wait > 0) await sleep(wait);
    this.lastAt = Date.now();
    const response = await coordinated(url, headers, this.timeoutMs, this.maxRetries, this.fetchImpl, this.stats, opts.force || opts.cacheTtlMs === 0, this.lane);
    const endpointClass = pathname.split('/').filter(Boolean).slice(0,2).join('/') || 'unknown';
    const result = response.headers.get('x-sstats-result') ?? (response.ok ? 'ok' : 'error');
    this.stats.diag.byEndpoint[endpointClass] = (this.stats.diag.byEndpoint[endpointClass] || 0) + 1;
    this.stats.diag.byResult[result] = (this.stats.diag.byResult[result] || 0) + 1;
    this.stats.diag.byLane[this.lane] = (this.stats.diag.byLane[this.lane] || 0) + 1;
    if (!response.ok) throw Object.assign(new Error(`SStats HTTP ${response.status}`), {
      status: response.status, code: result
    });
    const data = await response.json() as T;
    this.writeCache(key, { __cache: { url: url.href, fetchedAt: new Date().toISOString(), status: 200 }, data });
    return { data, status: 200, fromCache: response.headers.has('x-sstats-cache'), url: url.href };
  }
}
