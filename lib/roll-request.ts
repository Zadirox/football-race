import type { DiceTier } from '@/lib/game/dice';

export type RollRequest = { matchdayId: string; tier: DiceTier; idempotencyKey: string };

export const ROLL_KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createRollKey(source: Pick<Crypto, 'getRandomValues'> & Partial<Pick<Crypto, 'randomUUID'>>): string {
  if (typeof source.randomUUID === 'function') return source.randomUUID();
  // randomUUID requires a secure context; getRandomValues also works on local HTTP.
  const bytes = source.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64;
  bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function parseUncertainRoll(raw: string | null, matchdayId: string): RollRequest | null {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as Partial<RollRequest> | null;
    if (value && value.matchdayId === matchdayId && value.tier &&
        ['wood', 'bronze', 'silver', 'gold'].includes(value.tier) &&
        typeof value.idempotencyKey === 'string' && ROLL_KEY_RE.test(value.idempotencyKey)) {
      return { matchdayId, tier: value.tier, idempotencyKey: value.idempotencyKey };
    }
  } catch {
    // A corrupt saved request is not usable.
  }
  return null;
}
