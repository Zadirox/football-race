import { describe, expect, it } from 'vitest';
import { ACHIEVEMENTS_CATALOG } from '@/lib/achievements/catalog';

describe('achievements catalog', () => {
  it('has unique ids and valid tiers', () => {
    const ids = new Set(ACHIEVEMENTS_CATALOG.map((a) => a.id));
    expect(ids.size).toBe(ACHIEVEMENTS_CATALOG.length);
    for (const a of ACHIEVEMENTS_CATALOG) {
      for (const t of a.tiers) expect(['bronze','silver','gold','diamond']).toContain(t.tier);
    }
  });

  it('progressive achievements define 4 tiers in order', () => {
    const progressive = ACHIEVEMENTS_CATALOG.filter((a) => a.kind === 'progressive');
    for (const a of progressive) {
      expect(a.tiers.map((t) => t.tier)).toEqual(['bronze','silver','gold','diamond']);
    }
  });

  it('has user-friendly copy without draft markers', () => {
    for (const a of ACHIEVEMENTS_CATALOG) {
      expect(a.title.trim().length).toBeGreaterThan(0);
      expect(a.description.trim().length).toBeGreaterThan(0);
      expect(a.description).not.toMatch(/draft|чернов/i);
      expect(a.title).not.toMatch(/draft|чернов/i);
    }
  });
});
