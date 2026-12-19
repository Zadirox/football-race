import { describe, expect, it } from 'vitest';
import { readConfirmedWinterReward } from '@/lib/game/winter-reward-receipt';

const receiptId = 'progress-host:chapter-2:record-1';
const context = { source: 'server-confirmed', receiptId } as const;

describe('presentation-only winter reward receipt adapter', () => {
  it.each([
    { kind: 'promotion', division: 'professional', rows: [{ key: 'example-record', label: 'Начисленная запись' }] },
    { kind: 'briefcase', division: 'legend', rows: [] },
    { kind: 'tactical', items: [{ item: 'trip', count: 2 }, { item: 'shield', count: 1 }] },
    { kind: 'draft', selected: { id: 'existing-id', title: 'Выбранный игрок', imageSrc: '/art/player.jpg' } },
    { kind: 'identity', cosmeticId: 'dice-absolute-zero' },
    { kind: 'racer', dice: [{ tier: 'silver', count: 2 }, { tier: 'gold', count: 1 }] },
  ] as const)('maps genuine $kind records without generating contents', payload => {
    const raw = { ...context, ...payload };
    const seen = readConfirmedWinterReward(raw, { receiptId, kind: payload.kind });
    expect(seen).toEqual(raw);
    expect(seen).not.toBe(raw);
    expect(readConfirmedWinterReward(raw, { receiptId: 'wrong', kind: payload.kind })).toBeNull();
  });

  it('rejects local examples and mismatched type, kind and receipt', () => {
    const raw = { ...context, kind: 'tactical', items: [{ item: 'shield', count: 1 }] };
    for (const candidate of [null, {}, false, { ...raw, source: 'local-preview' }, { ...raw, kind: 'racer' },
      { ...raw, receiptId: 'wrong' }]) {
      expect(readConfirmedWinterReward(candidate, { receiptId, kind: 'tactical' })).toBeNull();
    }
  });

  it('rejects malformed, duplicate or unrecognized tactical/dice grants instead of guessing', () => {
    for (const items of [[], [{ item: 'fake', count: 1 }], [{ item: 'toString', count: 1 }], [{ item: 'shield', count: -1 }],
      [{ item: 'shield', count: 1.1 }], [{ item: 'shield', count: '1' }], [{ item: 'shield', count: 1 }, { item: 'shield', count: 3 }]]) {
      expect(readConfirmedWinterReward({ ...context, kind: 'tactical', items }, { receiptId, kind: 'tactical' })).toBeNull();
    }
    expect(readConfirmedWinterReward({ ...context, kind: 'racer', dice: [{ tier: 'gold', count: 0 }] }, { receiptId, kind: 'racer' })).toBeNull();
  });

  it('rejects unauthorized image domains and divisions, does not clean up mismatches into valid-looking data', () => {
    for (const imageSrc of ['//example.org/player', 'https://example.org/player', '/../../player', '/img?q=a']) {
      const selected = { id: 'id', title: 'player', imageSrc };
      expect(readConfirmedWinterReward({ ...context, kind: 'draft', selected }, { receiptId, kind: 'draft' })).toBeNull();
    }
    const rows = [{ key: 'same', label: 'A' }, { key: 'same', label: 'B' }];
    expect(readConfirmedWinterReward({ ...context, kind: 'promotion', division: 'amateur', rows: [] }, { receiptId, kind: 'promotion' })).toBeNull();
    expect(readConfirmedWinterReward({ ...context, kind: 'promotion', division: 'elite', rows }, { receiptId, kind: 'promotion' })).toBeNull();
  });
});
