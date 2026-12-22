import { describe, expect, test } from 'vitest';
import { advanceSnowmanState, createSnowmanState, viewSnowmanState } from '@/lib/repo/trials/snowman';

describe('Snowman shootout (047.5)', () => {
  test('creates deterministic schedule with required config and enough targets', () => {
    const signatures = new Set<string>();
    for (let seed = 0; seed < 32; seed++) {
      const state = createSnowmanState(String(seed));
      expect(state.duration).toBe(40000);
      expect(state.required).toBe(20);
      expect(state.maxStrikes).toBe(3);
      expect(state.targets.length).toBeGreaterThanOrEqual(28);
      expect(state.attacks.length).toBeGreaterThanOrEqual(5);
      // max 4 active at once
      for (let t = 0; t <= state.duration; t += 250) {
        const active = state.targets.filter((x: any) => x.spawnAt <= t && t < x.expiresAt).length;
        expect(active).toBeLessThanOrEqual(4);
      }
      // no attacks right at start and not after end
      for (const a of state.attacks as any[]) {
        expect(a.warnAt).toBeGreaterThanOrEqual(3000);
        expect(a.impactAt).toBeLessThanOrEqual(state.duration - 300);
        expect(a.throwAt).toBeGreaterThan(a.warnAt);
        expect(a.impactAt).toBeGreaterThan(a.throwAt);
        expect(a.impactAt - a.throwAt).toBeGreaterThanOrEqual(2000);
        expect(a.impactAt - a.throwAt).toBeLessThanOrEqual(2500);
        expect(a.throwAt - a.warnAt).toBeGreaterThanOrEqual(800);
        expect(a.throwAt - a.warnAt).toBeLessThanOrEqual(1200);
      }
      // spacing between attacks
      for (let i = 1; i < (state.attacks as any[]).length; i++) {
        expect((state.attacks as any[])[i]!.warnAt - (state.attacks as any[])[i - 1]!.impactAt).toBeGreaterThanOrEqual(2500);
      }
      signatures.add((state.targets as any[]).map((x: any) => `${x.spawnAt}:${x.x}:${x.y}`).join(','));
    }
    expect(signatures.size).toBe(32);
  });

  test('hitting a normal target gives +1 and target disappears (idempotent)', () => {
    const state = createSnowmanState('hit');
    const target = state.targets[0]!;
    advanceSnowmanState(state, target.spawnAt + 20, { type: 'hit', id: target.id });
    expect(state.hits).toBe(1);
    advanceSnowmanState(state, target.spawnAt + 40, { type: 'hit', id: target.id }); // double click
    expect(state.hits).toBe(1);
    const view = viewSnowmanState(state, 1000, 1000 + target.spawnAt + 50);
    expect(view.phase).toBe('arena');
    if (view.phase === 'arena') {
      expect(view.targets.some((t: any) => t.id === target.id)).toBe(false);
      expect(view.schedule.hitIds).toContain(target.id);
    }
  });

  test('hitting expired or not-yet-spawned target does not count', () => {
    const state = createSnowmanState('miss');
    const target = state.targets[0]!;
    advanceSnowmanState(state, target.spawnAt - 10, { type: 'hit', id: target.id });
    expect(state.hits).toBe(0);
    advanceSnowmanState(state, target.expiresAt + 10, { type: 'hit', id: target.id });
    expect(state.hits).toBe(0);
  });

  test('successful intercept prevents life loss and does not add score', () => {
    const state = createSnowmanState('intercept');
    const attack = state.attacks[0]!;
    advanceSnowmanState(state, attack.throwAt + 100, { type: 'intercept', id: attack.id });
    expect(state.interceptedIds).toContain(attack.id);
    expect(state.strikes).toBe(0);
    expect(state.hits).toBe(0);
    advanceSnowmanState(state, attack.impactAt + 100);
    expect(state.strikes).toBe(0); // no late damage
  });

  test('missed interception costs one life at impact', () => {
    const state = createSnowmanState('damage');
    const attack = state.attacks[0]!;
    advanceSnowmanState(state, attack.impactAt + 10);
    expect(state.strikes).toBe(1);
    expect(state.missedAttackIds).toContain(attack.id);
  });

  test('intercept after impact does not count', () => {
    const state = createSnowmanState('late');
    const attack = state.attacks[0]!;
    advanceSnowmanState(state, attack.impactAt + 10);
    expect(state.strikes).toBe(1);
    advanceSnowmanState(state, attack.impactAt + 20, { type: 'intercept', id: attack.id });
    expect(state.interceptedIds).not.toContain(attack.id);
    expect(state.strikes).toBe(1);
  });

  test('replay/double intercept is idempotent', () => {
    const state = createSnowmanState('replay');
    const attack = state.attacks[0]!;
    advanceSnowmanState(state, attack.throwAt + 100, { type: 'intercept', id: attack.id });
    advanceSnowmanState(state, attack.throwAt + 150, { type: 'intercept', id: attack.id });
    expect((state.interceptedIds as any[]).filter((id: any) => id === attack.id)).toHaveLength(1);
    expect(state.interceptCount).toBe(1);
  });

  test('actions after round end are ignored safely', () => {
    const state = createSnowmanState('ended');
    advanceSnowmanState(state, 40000);
    expect(state.result).toBeTruthy();
    const hits = state.hits;
    advanceSnowmanState(state, 40000, { type: 'hit', id: 0 });
    expect(state.hits).toBe(hits);
  });

  test('loss on 3 missed attacks; ends at 3rd impact', () => {
    const state = createSnowmanState('lose');
    const [a1, a2, a3] = state.attacks;
    advanceSnowmanState(state, a1!.impactAt + 5);
    expect(state.strikes).toBe(1);
    expect(state.result).toBeNull();
    advanceSnowmanState(state, a2!.impactAt + 5);
    expect(state.strikes).toBe(2);
    expect(state.result).toBeNull();
    advanceSnowmanState(state, a3!.impactAt + 5);
    expect(state.strikes).toBe(3);
    expect(state.result?.won).toBe(false);
    expect(state.result?.at).toBe(a3!.impactAt);
  });

  test('win when enough hits and survived until timer', () => {
    const state = createSnowmanState('win');
    // walk time: intercept attacks and hit targets
    for (let t = 500; t <= 40000 && !state.result; t += 200) {
      const attack = (state.attacks as any[]).find((a: any) => t >= a.throwAt + 80 && t < a.impactAt - 80 && !state.interceptedIds.includes(a.id) && !state.missedAttackIds.includes(a.id));
      if (attack) {
        advanceSnowmanState(state, t, { type: 'intercept', id: attack.id });
        continue;
      }
      if (state.hits < state.required) {
        const target = (state.targets as any[]).find((x: any) => x.spawnAt <= t && t < x.expiresAt - 100 && !state.hitIds.includes(x.id));
        if (target) { advanceSnowmanState(state, t, { type: 'hit', id: target.id }); continue; }
      }
      advanceSnowmanState(state, t);
    }
    advanceSnowmanState(state, 40000);
    expect(state.hits).toBeGreaterThanOrEqual(state.required);
    expect(state.result?.won).toBe(true);
  });

  test('cannot win by score alone after timer miss', () => {
    const state = createSnowmanState('timeout');
    // no hits
    advanceSnowmanState(state, 40000);
    expect(state.result?.won).toBe(false);
  });

  test('simultaneous defense and offense: intercept does not affect score, hit does not affect lives', () => {
    const state = createSnowmanState('both');
    const attack = (state.attacks as any[]).find((a: any) => (state.targets as any[]).some((t: any) => t.spawnAt <= a.throwAt + 100 && t.expiresAt > a.throwAt + 100))!;
    const target = (state.targets as any[]).find((t: any) => t.spawnAt <= attack.throwAt + 100 && t.expiresAt > attack.throwAt + 100)!;
    advanceSnowmanState(state, attack.throwAt + 100, { type: 'intercept', id: attack.id });
    expect(state.strikes).toBe(0);
    expect(state.hits).toBe(0);
    advanceSnowmanState(state, attack.throwAt + 120, { type: 'hit', id: target.id });
    expect(state.hits).toBe(1);
    expect(state.strikes).toBe(0);
  });

  test('nonexistent ids are ignored', () => {
    const state = createSnowmanState('fake');
    advanceSnowmanState(state, 5000, { type: 'hit', id: 9999 });
    advanceSnowmanState(state, 5000, { type: 'intercept', id: 9999 });
    expect(state.hits).toBe(0);
    expect(state.interceptCount).toBe(0);
    expect(state.strikes).toBe(0);
  });

  test('view exposes schedule for local rendering', () => {
    const state = createSnowmanState('view');
    const view = viewSnowmanState(state, 1000, 1000 + 2000);
    expect(view.phase).toBe('arena');
    if (view.phase === 'arena') {
      expect(Array.isArray(view.schedule.targets)).toBe(true);
      expect(Array.isArray(view.schedule.attacks)).toBe(true);
      expect(view.schedule.targets.length).toBe(state.targets.length);
      expect(view.schedule.attacks.length).toBe(state.attacks.length);
    }
  });
});
