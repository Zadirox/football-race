import { strict as assert } from "node:assert";
import { describe, expect, it } from 'vitest';
import { createFootballState, viewFootballState, type FootballTrialId } from '@/lib/repo/trials/football';
import { createGiftState, viewGiftState } from '@/lib/repo/trials/gift';
import { createPassengerState, viewPassengerState } from '@/lib/repo/trials/passenger';

describe('public terminal results for ordinary winter module trials', () => {
  const cases = [
    { id: 'fan', view: () => { const id: FootballTrialId = 'fan'; return { state: createFootballState(id, 'ui-contract'), get: viewFootballState.bind(null, id) }; } },
    { id: 'manholeUltra', view: () => { const id: FootballTrialId = 'manholeUltra'; return { state: createFootballState(id, 'ui-contract'), get: viewFootballState.bind(null, id) }; } },
    { id: 'gift', view: () => ({ state: createGiftState('ui-contract'), get: viewGiftState }) },
    { id: 'passenger', view: () => ({ state: createPassengerState('ui-contract'), get: viewPassengerState }) },
  ] as const;

  it.each(cases)('$id exposes an authoritative result only at completion', ({ view }) => {
    const { state, get } = view();
    // The test checks the presentation contract, not the rules that produce the result.
    const wire = get as (s: typeof state, playAt: number, now: number) => unknown;
    expect(wire(state, 1000, 900)).toEqual({ phase: 'countdown', playAt: 1000 });
    expect(wire(state, 1000, 1100)).not.toHaveProperty('result');
    for (const won of [false, true]) {
      const result = { won, reason: 'Проверка результата', score: '5 / 5', at: 3200 };
      state.result = result;
      expect(wire(state, 1000, 4200)).toMatchObject({ phase: 'done', result });
    }
  });
});

describe('live football screens render redacted public prompts', () => {
  it.each(['fan','manholeUltra'] as const)('renders all rounds in %s without the hidden answer ID', async (id) => {
    const { footballSpec } = await import('@/lib/repo/trials/football-master.mjs');
    const original = createFootballState(id, 'live-public');
    for (let index = 0; index < original.questions.length; index++) {
      const current = { ...original, index, phase: 'question' as const };
      const publicView = viewFootballState(id, current, 1000, 1200);
      assert('state' in publicView);
      const question = publicView.state.questions[index]!;
      expect(question).not.toHaveProperty('correct');
      expect(question).not.toHaveProperty('source');
      const host = { contains: () => false, querySelector: () => null, querySelectorAll: () => [], dataset: {}, innerHTML: '', ownerDocument: { activeElement: null } };
      footballSpec(id).view(host, publicView.state, { preflight: true });
      expect(host.innerHTML).toContain(`data-ft-kind="${question.kind}"`);
      expect(host.innerHTML).toContain('data-ft-do=');
    }
  });
});

it('sends only the exact fields accepted by the strict live football action contract', async () => {
  const { footballSpec } = await import('@/lib/repo/trials/football-master.mjs');
  const sent: unknown[] = [];
  const controls = ['pick', 'order', 'pair', 'undo', 'submit'].map(ftDo => ({
    dataset: { ftDo, ftId: ['pick','order','pair'].includes(ftDo) ? 'public-choice' : undefined, ftRow: ftDo === 'pair' ? '1' : undefined },
    getAttribute: () => null, disabled: false,
    addEventListener: (_: string, handler: () => void) => handler(),
  }));
  const host = { contains: () => false, querySelector: () => null, querySelectorAll: () => controls, dataset: {}, innerHTML: '', ownerDocument: { activeElement: null } };
  const id = 'manholeUltra';
  const state = { ...createFootballState(id, 'live-action'), phase: 'question' as const };
  const publicView = viewFootballState(id, state, 1000, 1200);
  assert('state' in publicView);
  footballSpec(id).view(host, publicView.state, { preflight: true, send: (action: unknown) => sent.push(action) });
  expect(sent).toStrictEqual([
    { type: 'pick', round: 0, id: 'public-choice' },
    { type: 'order', round: 0, id: 'public-choice' },
    { type: 'pair', round: 0, id: 'public-choice', row: 1 },
    { type: 'undo', round: 0 },
    { type: 'submit', round: 0 },
  ]);
});
