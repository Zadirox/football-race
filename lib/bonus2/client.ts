/**
 * B2 SSTATS client (isolated). Rate limit + exponential backoff + jitter + Retry-After.
 * Изолированный клиент. Персональный ключ только в заголовке при явном выборе.
 */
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
};

type CacheMeta = { url: string; fetchedAt: string; status: number; headers?: Record<string, string> };

function sleep(ms: number) { return new Promise((r) => setTimeout(r, ms)); }
function jitter(ms: number) { return Math.round(ms * (0.7 + Math.random() * 0.6)); }

function safeName(s: string) {
  return s.replace(/https?:\/\//g, '').replace(/[^a-zA-Z0-9._=-]+/g, '_').slice(0, 180);
}

export class SstatsClient {
  baseUrl: string;
  cacheDir: string;
  minIntervalMs: number;
  maxRetries: number;
  timeoutMs: number;
  fetchImpl: FetchLike;
  private readonly usePersonalKey: boolean;
  private lastAt = 0;
  stats = { requests: 0, cacheHits: 0, retries: 0, rateLimited: 0, errors: 0 };

  constructor(opts: ClientOptions) {
    this.baseUrl = opts.baseUrl ?? 'https://api.sstats.net';
    this.usePersonalKey = opts.usePersonalKey === true;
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
    fs.writeFileSync(p, JSON.stringify(value, null, 2));
  }

  async getJson<T = any>(pathname: string, params: Record<string, string | number | undefined | null> = {}, opts: { cacheTtlMs?: number; force?: boolean; cacheKey?: string } = {}): Promise<{ data: T; status: number; fromCache: boolean; url: string }> {
    const url = new URL(this.baseUrl + pathname);
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null || v === '') continue;
      url.searchParams.set(k, String(v));
    }
    const key = opts.cacheKey ?? url.toString();
    if (!opts.force) {
      const cached = this.readCache(key);
      if (cached && cached.__cache?.status === 200) {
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
      if (url.origin !== 'https://api.sstats.net' || process.env.SSTATS_ENABLED !== 'true') {
        throw new Error('Запрос с персональным ключом SStats не разрешён');
      }
      const keyFromEnv = process.env.SSTATS_API_KEY?.trim();
      if (!keyFromEnv) throw new Error('Не задан SSTATS_API_KEY');
      headers.apikey = keyFromEnv;
    }

    let attempt = 0;
    while (true) {
      attempt++;
      const wait = this.minIntervalMs - (Date.now() - this.lastAt);
      if (wait > 0) await sleep(wait);
      this.lastAt = Date.now();
      this.stats.requests++;
      let res: Response;
      try {
        res = await this.fetchImpl(url, { headers, redirect: this.usePersonalKey ? 'error' : 'follow', signal: AbortSignal.timeout(this.timeoutMs) });
      } catch (err) {
        this.stats.errors++;
        if (attempt <= this.maxRetries) {
          this.stats.retries++;
          await sleep(jitter(Math.min(30_000, 1000 * 2 ** (attempt - 1))));
          continue;
        }
        throw err;
      }
      const text = await res.text();
      if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
        this.stats.rateLimited += res.status === 429 ? 1 : 0;
        this.stats.errors++;
        if (attempt <= this.maxRetries) {
          this.stats.retries++;
          const ra = res.headers.get('retry-after');
          const raMs = ra ? ( /^\d+$/.test(ra) ? Number(ra) * 1000 : (Date.parse(ra) - Date.now()) ) : NaN;
          const backoff = Number.isFinite(raMs) && raMs > 0 ? raMs : Math.min(60_000, 1000 * 2 ** (attempt - 1));
          await sleep(jitter(backoff));
          continue;
        }
      }
      let data: any = null;
      try { data = text ? JSON.parse(text) : null; } catch { data = { __raw: text }; }
      const payload = { __cache: { url: url.toString(), fetchedAt: new Date().toISOString(), status: res.status } as CacheMeta, data };
      if (res.status === 200) this.writeCache(key, payload);
      if (!res.ok) {
        const err: any = new Error(`HTTP ${res.status} for ${url}`);
        err.status = res.status; err.body = data;
        throw err;
      }
      return { data: data as T, status: res.status, fromCache: false, url: url.toString() };
    }
  }
}
