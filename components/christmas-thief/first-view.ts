/** A single automatic reward presentation is allowed per browser profile.
 * Server owns pending/seen; ordinary replay never acquires the claim or writes it.
 */
type Lease = { owner: string; ts: number };
type FirstViewOptions = {
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  key?: string;
  now?: () => number;
  ttlMs?: number;
};

const DEFAULT_KEY = 'footballrace:secret-hunter:first-view:v1';
const DEFAULT_TTL_MS = 120_000;
let activeClaim: symbol | null = null;

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
  } catch { /* private mode / denied */ }
  return null;
}

function readLease(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, key: string): Lease | null {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Lease>;
    if (typeof parsed.owner !== 'string' || typeof parsed.ts !== 'number') return null;
    return { owner: parsed.owner, ts: parsed.ts };
  } catch {
    return null;
  }
}

function writeLease(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, key: string, lease: Lease): boolean {
  try {
    storage.setItem(key, JSON.stringify(lease));
    return true;
  } catch {
    return false;
  }
}

function removeLease(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, key: string, owner: string): void {
  try {
    const current = readLease(storage, key);
    if (current && current.owner !== owner) return;
    storage.removeItem(key);
  } catch { /* ignore */ }
}


export async function acquireThiefFirstView(options: FirstViewOptions = {}): Promise<(() => void) | null> {
  const key = options.key ?? DEFAULT_KEY;
  // Atomic cross-tab coordination when available.
  if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
    if (activeClaim) return null;
    return await new Promise<(() => void) | null>((resolve) => {
      let settled = false;
      const finish = (value: (() => void) | null) => { if (settled) return; settled = true; resolve(value); };
      navigator.locks.request(key, { ifAvailable: true }, async (lock) => {
        if (!lock) { finish(null); return; }
        const release = beginThiefFirstView(options);
        if (!release) { finish(null); return; }
        let unlock!: () => void;
        const held = new Promise<void>((r) => { unlock = r; });
        finish(() => { try { release(); } finally { unlock(); } });
        await held;
      }).catch(() => { finish(null); });
    });
  }
  return beginThiefFirstView(options);
}
export function beginThiefFirstView(options: FirstViewOptions = {}): (() => void) | null {
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const key = options.key ?? DEFAULT_KEY;
  const now = options.now ?? (() => Date.now());
  const ttlMs = options.ttlMs ?? DEFAULT_TTL_MS;
  if (activeClaim) return null;
  const owner = `claim:${now()}:${Math.random().toString(36).slice(2)}`;
  if (storage) {
    const current = readLease(storage, key);
    if (current && current.owner !== owner && now() - current.ts < ttlMs) return null;
    if (writeLease(storage, key, { owner, ts: now() })) {
      const claim = Symbol();
      activeClaim = claim;
      let done = false;
      const release = () => {
        if (done) return;
        done = true;
        if (typeof window !== 'undefined') window.removeEventListener('pagehide', release);
        if (activeClaim === claim) activeClaim = null;
        removeLease(storage, key, owner);
      };
      if (typeof window !== 'undefined') window.addEventListener('pagehide', release);
      return release;
    }
    // Storage exists but unusable (quota/private). Fall back to in-memory only.
  }
  const claim = Symbol();
  activeClaim = claim;
  return () => {
    if (activeClaim === claim) activeClaim = null;
  };
}
