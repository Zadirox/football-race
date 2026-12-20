import { describe, expect, it } from 'vitest';
import { validateLineupPayload, validateGameMetaPayload } from '@/lib/bonus2/performance/runtime_validation';

describe('bonus2 runtime validation', () => {
  it('accepts valid lineup payload', () => {
    const res = validateLineupPayload({ data: [{ playerId: 1, playerName: 'A', position: 'Midfielder', statistics: { rating: 7 } }] });
    expect(res.ok).toBe(true);
  });

  it('rejects missing data array', () => {
    const res = validateLineupPayload({ foo: 1 });
    expect(res.ok).toBe(false);
  });

  it('flags missing player id as error', () => {
    const res = validateLineupPayload({ data: [{ playerName: 'A', statistics: {} }] });
    expect(res.ok).toBe(false);
    expect(res.issues.some(i => i.message.includes('missing playerId'))).toBe(true);
  });

  it('warns but does not fail on missing statistics', () => {
    const res = validateLineupPayload({ data: [{ playerId: 1, playerName: 'A' }] });
    expect(res.ok).toBe(true);
    expect(res.issues.some(i => i.severity === 'warning')).toBe(true);
  });

  it('validates game meta payload warnings', () => {
    const res = validateGameMetaPayload({ data: { id: 1 } });
    expect(res.ok).toBe(true);
    expect(res.issues.length).toBeGreaterThan(0);
  });
});
