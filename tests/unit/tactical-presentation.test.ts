import { describe, expect, it } from 'vitest';
import { acceptsTacticalReceipt, presentableIntent, type TacticalPresentation, type TacticalPresentationReceipt } from '@/lib/game/tactical-presentation';

const view: TacticalPresentation = {
  source: 'local-preview',
  sequences: {
    shield: { kind: 'ready', confirmation: 'trigger' },
    'second-chance': { kind: 'unavailable', message: 'not available' },
    cleanse: { kind: 'target', confirmation: 'confirm', legend: 'choose', options: [{ token: 'opaque', label: 'choice' }] },
    trip: { kind: 'target', confirmation: 'confirm', legend: 'choose', options: [] },
  },
};
describe('tactical presentation is a projection, not gameplay', () => {
  it('only emits a candidate choice from the current projection', () => {
    expect(presentableIntent('shield', view.sequences.shield, 'ignored')).toEqual({ item: 'shield' });
    expect(presentableIntent('second-chance', view.sequences['second-chance'], '')).toBe(null);
    expect(presentableIntent('cleanse', view.sequences.cleanse, 'unknown')).toBe(null);
    expect(presentableIntent('cleanse', view.sequences.cleanse, 'opaque')).toEqual({ item: 'cleanse', targetToken: 'opaque' });
    expect(presentableIntent('trip', view.sequences.trip, 'opaque')).toBe(null);
  });
  it('does not present a mismatched receipt or let a local receipt stand in for a server one', () => {
    const intent = { item: 'shield' } as const;
    const receipt: TacticalPresentationReceipt = { source: 'local-preview', item: 'shield', eventId: 'unique', kind: 'played', heading: 'h', detail: 'd' };
    expect(acceptsTacticalReceipt(intent, view, receipt)).toBe(true);
    expect(acceptsTacticalReceipt(intent, view, { ...receipt, source: 'server' })).toBe(false);
    expect(acceptsTacticalReceipt(intent, { ...view, source: 'server' }, receipt)).toBe(false);
    expect(acceptsTacticalReceipt(intent, view, { ...receipt, item: 'trip' })).toBe(false);
    expect(acceptsTacticalReceipt(intent, view, { ...receipt, eventId: '' })).toBe(false);
  });
});
