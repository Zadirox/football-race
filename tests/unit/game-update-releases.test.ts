import { describe, expect, it } from 'vitest';
import { gameUpdates, winterCapitalUpdate } from '../../lib/game/update-releases';
import { publishedUpdates, updateSeenKey, type GameUpdate } from '../../lib/game/update-release-state';

const now = Date.parse('2026-12-15T00:00:00Z');
const published = (id: string, publishedAt: string | null): GameUpdate =>
  ({ ...winterCapitalUpdate, id, publishedAt, publication: 'published' });

describe('update publication', () => {
  it('does not publish the QA draft in ordinary play', () => {
    expect(publishedUpdates(gameUpdates, now)).toEqual([]);
  });
  it('filters scheduled, undated and invalid releases, newest first', () => {
    expect(publishedUpdates([
      published('old', '2026-12-01T00:00:00Z'), published('future', '2026-12-16T00:00:00Z'),
      published('new', '2026-12-15T00:00:00Z'), published('none', null), published('invalid', 'bad-date'),
    ], now).map(issue => issue.id)).toEqual(['new', 'old']);
  });
  it('scopes local history separately by account and issue with unambiguous keys', () => {
    expect(updateSeenKey('a', 'winter')).not.toBe(updateSeenKey('b', 'winter'));
    expect(updateSeenKey('a', 'holiday')).not.toBe(updateSeenKey('a', 'winter'));
    expect(updateSeenKey('a:b', 'c')).not.toBe(updateSeenKey('a', 'b:c'));
  });
  it('keeps secrets as an unillustrated teaser, with unique navigation ids', () => {
    const { sections } = winterCapitalUpdate;
    expect(new Set(sections.map(s => s.id)).size).toBe(8);
    expect(sections.find(s => s.id === 'secrets')?.media).toBeUndefined();
    expect(JSON.stringify(winterCapitalUpdate)).not.toMatch(/christmas-thief|тайного архива|спасательная операция/i);
  });
});
