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
  it('keeps the approved GUM illustration and spoiler-free teaser, with unique navigation ids', () => {
    const { sections } = winterCapitalUpdate;
    expect(new Set(sections.map(s => s.id)).size).toBe(8);
    const teaser = sections.find(s => s.id === 'secrets');
    expect(teaser?.layout).toBe('letter');
    expect(teaser?.media).toEqual([{
      src: 'https://commons.wikimedia.org/wiki/Special:FilePath/Moscow_GUM_Middle_Line_view_from_2nd_floor.jpg',
      alt: 'ГУМ внутри',
      credit: expect.stringMatching(/A\.Savin.*Wikimedia Commons.*FAL/),
    }]);
    expect(JSON.stringify(winterCapitalUpdate)).not.toMatch(/christmas-thief|тайного архива|спасательная операция/i);
  });
});
