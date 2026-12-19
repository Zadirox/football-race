import { describe, expect, it } from 'vitest';
import { publishedUpdates, shouldMarkUpdateSeenOnClose, type GameUpdate } from '@/lib/game/update-release-state';
import { winterArrivalDisposition } from '@/components/winter-immersion/arrival-direction';
import { parseWinterArrivalEntryId, winterArrivalEntryId } from '@/lib/game/winter-arrival-contract';

const release = (overrides: Partial<GameUpdate>): GameUpdate => ({
  id: 'r1',
  title: 't',
  label: 'l',
  publication: 'published',
  publishedAt: '2026-12-01T10:00:00.000Z',
  cover: { src: '/a.png', alt: 'a' },
  theme: 'winter',
  sections: [],
  ...overrides,
});

describe('update release publication rules', () => {
  it('filters drafts and future releases, sorts newest first', () => {
    const now = Date.parse('2026-12-10T00:00:00.000Z');
    const out = publishedUpdates([
      release({ id: 'draft', publication: 'draft', publishedAt: '2026-12-01T00:00:00.000Z' }),
      release({ id: 'future', publication: 'published', publishedAt: '2026-12-11T00:00:00.000Z' }),
      release({ id: 'old', publication: 'published', publishedAt: '2026-12-01T00:00:00.000Z' }),
      release({ id: 'new', publication: 'published', publishedAt: '2026-12-09T00:00:00.000Z' }),
    ], now);
    expect(out.map((r) => r.id)).toEqual(['new', 'old']);
  });

  it('marks seen only on deliberate close/skip/complete', () => {
    expect(shouldMarkUpdateSeenOnClose('close')).toBe(true);
    expect(shouldMarkUpdateSeenOnClose('skip')).toBe(true);
    expect(shouldMarkUpdateSeenOnClose('complete')).toBe(true);
  });
});

describe('winter arrival contracts', () => {
  it('builds and parses stable own entry id', () => {
    const id = winterArrivalEntryId('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', 2);
    expect(parseWinterArrivalEntryId(id)).toEqual({
      seasonId: '11111111-1111-1111-1111-111111111111',
      profileId: '22222222-2222-2222-2222-222222222222',
      chapter: 2,
    });
    expect(parseWinterArrivalEntryId('bad')).toBeNull();
    expect(parseWinterArrivalEntryId('11111111-1111-1111-1111-111111111111:22222222-2222-2222-2222-222222222222:3')).toBeNull();
  });

  it('plays only for own first entry and defers while busy/not ready', () => {
    expect(winterArrivalDisposition({ kind: 'visitor' }, { busy: false, targetReady: true })).toBe('omit');
    expect(winterArrivalDisposition({ kind: 'already-visited' }, { busy: false, targetReady: true })).toBe('omit');
    expect(winterArrivalDisposition({ kind: 'own-first-entry', entryId: 'e1' }, { busy: true, targetReady: true })).toBe('defer');
    expect(winterArrivalDisposition({ kind: 'own-first-entry', entryId: 'e1' }, { busy: false, targetReady: false })).toBe('defer');
    expect(winterArrivalDisposition({ kind: 'own-first-entry', entryId: 'e1' }, { busy: false, targetReady: true })).toBe('play');
    expect(winterArrivalDisposition({ kind: 'own-first-entry', entryId: 'e1' }, { busy: false, targetReady: true, handledEntryId: 'e1' })).toBe('omit');
  });
});
