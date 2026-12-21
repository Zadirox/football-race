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

  it('progressive achievements define ordered tiers (bronze..diamond subset)', () => {
    const progressive = ACHIEVEMENTS_CATALOG.filter((a) => a.kind === 'progressive');
    const allowed = ['bronze','silver','gold','diamond'];
    for (const a of progressive) {
      const tiers = a.tiers.map((t) => t.tier);
      expect(tiers.length).toBeGreaterThanOrEqual(3);
      let last = -1;
      for (const t of tiers) {
        const idx = allowed.indexOf(t);
        expect(idx).toBeGreaterThan(last);
        last = idx;
      }
      expect(tiers[0]).toBe('bronze');
    }
  });

  it('has user-friendly copy without draft markers', () => {
    for (const a of ACHIEVEMENTS_CATALOG) {
      expect(a.title.trim().length).toBeGreaterThan(0);
      expect(a.description.trim().length).toBeGreaterThan(0);
      expect(a.description).not.toMatch(/draft|черновик/i);
      expect(a.title).not.toMatch(/draft|черновик/i);
    }
  });
});
