import { describe, expect, it } from 'vitest';
import { buildTriumphRewardSummary } from '@/lib/game/triumph-chest-details';
import { TRIUMPH_CHEST_CONFIG, TRIUMPH_CHEST_FAMILIES, type TriumphChestLevel } from '@/lib/game/triumph-chests';

const LEVELS: TriumphChestLevel[] = [1, 2, 3, 4];

function hasForbiddenLeak(text: string): boolean {
  return /(%|\bweight\b|\bbp\b|вероятн|шанс\s*\d|ролл|rng|seed|id:\s|uuid|playerName|cardId|optionKey)/i.test(text);
}

describe('triumph reward details (6x4)', () => {
  for (const family of TRIUMPH_CHEST_FAMILIES) {
    for (const level of LEVELS) {
      it(`${family} level ${level} returns short summary + structured details without leaks`, () => {
        const summary = buildTriumphRewardSummary({ family, level });
        expect(summary.publicContents).toBeTypeOf('string');
        expect(summary.publicContents.length).toBeGreaterThan(10);
        expect(summary.publicContents.length).toBeLessThanOrEqual(240);
        expect(hasForbiddenLeak(summary.publicContents)).toBe(false);

        const d = summary.publicDetails;
        expect(d.version).toBe('triumph-reward-details-v1');
        expect(d.family).toBe(family);
        expect(d.level).toBe(level);
        for (const bucket of [d.guaranteed, d.possible, d.conditions, d.steps] as const) {
          expect(Array.isArray(bucket)).toBe(true);
          for (const item of bucket) {
            expect(item.text).toBeTypeOf('string');
            expect(item.text.length).toBeGreaterThan(0);
            expect(hasForbiddenLeak(item.text)).toBe(false);
            if (item.imageKey) expect(hasForbiddenLeak(item.imageKey)).toBe(false);
          }
        }
      });
    }
  }

  it('racer pack quantities/ranges match real config', () => {
    for (const level of LEVELS) {
      const s = buildTriumphRewardSummary({ family: 'racer_pack', level });
      const cfg = TRIUMPH_CHEST_CONFIG.divisions[level === 1 ? 'professional' : level === 2 ? 'master' : level === 3 ? 'elite' : 'legend'].racerDice;
      const total = Object.values(cfg).reduce((n, v) => n + (v ?? 0), 0);
      expect(s.publicDetails.guaranteed.reduce((n, i) => n + (i.quantity ?? 0), 0)).toBe(total);
      expect(s.publicContents).toContain(String(total));
    }
  });

  it('tactical set count matches real config', () => {
    for (const level of LEVELS) {
      const s = buildTriumphRewardSummary({ family: 'tactical_set', level });
      const count = TRIUMPH_CHEST_CONFIG.divisions[level === 1 ? 'professional' : level === 2 ? 'master' : level === 3 ? 'elite' : 'legend'].tacticalItems;
      expect(s.publicDetails.guaranteed[0]?.quantity).toBe(count);
      expect(s.publicContents).toContain(String(count));
    }
  });

  it('scout draft uses safe hints (no playerName/rarity) and matches config picks/options', () => {
    for (const level of LEVELS) {
      const s = buildTriumphRewardSummary({ family: 'scout_draft', level });
      const cfg = TRIUMPH_CHEST_CONFIG.divisions[level === 1 ? 'professional' : level === 2 ? 'master' : level === 3 ? 'elite' : 'legend'].draft;
      expect(s.publicContents).toContain(String(cfg.picks));
      expect(s.publicContents).toContain(String(cfg.options));
      expect(s.publicContents.toLowerCase()).not.toContain('player');
      expect(JSON.stringify(s.publicDetails).toLowerCase()).not.toContain('playername');
      expect(JSON.stringify(s.publicDetails).toLowerCase()).not.toContain('rarity');
    }
  });

  it('mystery case shows outcome groups without percentages', () => {
    for (const level of LEVELS) {
      const s = buildTriumphRewardSummary({ family: 'mystery_case', level });
      expect(s.publicDetails.possible.length).toBe(4);
      expect(JSON.stringify(s.publicDetails)).not.toMatch(/%/);
    }
  });
});
