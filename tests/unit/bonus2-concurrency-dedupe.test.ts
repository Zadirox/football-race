import { describe, expect, it } from 'vitest';
import { ConcurrencyLimiter, InFlightDedupe } from '@/lib/bonus2/performance/concurrency';

describe('bonus2 concurrency/dedupe', () => {
  it('limits concurrent executions', async () => {
    const lim = new ConcurrencyLimiter(2);
    let active = 0;
    let maxActive = 0;
    const task = () => lim.run(async () => {
      active++; maxActive = Math.max(maxActive, active);
      await new Promise(r => setTimeout(r, 20));
      active--;
      return 1;
    });
    const res = await Promise.all([task(), task(), task(), task(), task()]);
    expect(res).toEqual([1,1,1,1,1]);
    expect(maxActive).toBeLessThanOrEqual(2);
  });

  it('dedupes in-flight calls by key', async () => {
    const d = new InFlightDedupe();
    let calls = 0;
    const fn = async () => { calls++; await new Promise(r => setTimeout(r, 20)); return 42; };
    const [a,b,c] = await Promise.all([d.run('k', fn), d.run('k', fn), d.run('k', fn)]);
    expect([a,b,c]).toEqual([42,42,42]);
    expect(calls).toBe(1);
  });
});
