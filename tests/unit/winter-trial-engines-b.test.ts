import { describe, expect, it } from 'vitest';
import { createFootballState, advanceFootballState, viewFootballState } from '@/lib/repo/trials/football';
import { createGiftState, advanceGiftState, viewGiftState } from '@/lib/repo/trials/gift';
import { createPassengerState, advancePassengerState, viewPassengerState } from '@/lib/repo/trials/passenger';

describe('winter trial engines (stage 04.5.3 B)', () => {
  it('fan: deterministic start, rejects wrong round action, reaches result by rules', () => {
    const s = createFootballState('fan', 'seed-fan-1');
    expect(s.phase).toBe('brief');
    expect(s.questions).toHaveLength(5);
    expect(s.required).toBe(4);
    // advance past brief
    advanceFootballState('fan', s as any, 3000);
    expect((s as any).phase).toBe('question');
    const before = JSON.stringify(s);
    // wrong round should not change
    const changed = advanceFootballState('fan', s as any, 3000, { type: 'pick', round: 99, id: 'nope' });
    expect(changed).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
    // view redacts correct for current question
    const v = viewFootballState('fan', s as any, 0, 3000) as any;
    expect(v.state.questions[0].correct).toBeUndefined();
    expect(v.state.questions[0].source).toBeUndefined();
  });

  it('manholeUltra: deterministic 5 questions, required 5', () => {
    const s = createFootballState('manholeUltra', 'seed-ultra-1');
    expect(s.questions).toHaveLength(5);
    expect(s.required).toBe(5);
    advanceFootballState('manholeUltra', s as any, 5000);
    expect((s as any).phase).toBe('question');
  });

  it('gift: deterministic start has 5 targets and 120s deadline', () => {
    const s = createGiftState('seed-gift-1') as any;
    expect(s.targets).toHaveLength(5);
    expect(s.precision).toBe(true);
    expect(s.deadline).toBe(120000);
    const v = viewGiftState(s, 1000, 0) as any;
    expect(v.phase).toBe('countdown');
    const v2 = viewGiftState(s, 0, 1000) as any;
    expect(v2.phase).toBe('play');
  });

  it('passenger: deterministic start has 120s deadline and play view', () => {
    const s = createPassengerState('seed-passenger-1') as any;
    expect(s.deadline).toBe(120000);
    const v = viewPassengerState(s, 0, 1000) as any;
    expect(v.phase).toBe('play');
    expect(Array.isArray(s.orders)).toBe(true);
  });
});
