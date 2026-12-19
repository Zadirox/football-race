import { describe, expect, it } from 'vitest';
import { qaWinterMapLoadout, readWinterMapLoadout, readWinterMapQaStart, WINTER_COSMETIC_KEYS } from '../lib/game/winter-cosmetics-map';
import { winterPresentationEnabled } from '../lib/game/winter-presentation-qa';

describe('winter map cosmetics projection', () => {
  it('only accepts renderer keys and cannot provision an exclusive aura', () => {
    expect(readWinterMapLoadout({ token: '01', dice: '07', aura: 'christmas-thief', trail: '../x' })).toEqual({
      token: '01', dice: undefined, aura: undefined, trail: undefined,
    });
    expect(readWinterMapLoadout(null)).toEqual({});
    expect(readWinterMapQaStart('christmas-thief')).toBeUndefined();
  });
  it('covers all frozen keys in six QA palettes and isolates ordinary keys', () => {
    for (const field of ['token', 'dice', 'trail', 'aura'] as const) {
      expect(new Set(WINTER_COSMETIC_KEYS.map((key) => qaWinterMapLoadout(key, 0)[field]))).toEqual(new Set(WINTER_COSMETIC_KEYS));
    }
    expect(qaWinterMapLoadout('01', 1)).not.toEqual(qaWinterMapLoadout('01', 0));
    expect(winterPresentationEnabled({})).toBe(false);
    expect(winterPresentationEnabled({ FOOTBALLRACE_VISUAL_QA: '1', VERCEL_ENV: 'production' })).toBe(false);
    expect(winterPresentationEnabled({ FOOTBALLRACE_VISUAL_QA: '1', SUPABASE_URL: 'https://remote.example' })).toBe(false);
    expect(winterPresentationEnabled({ FOOTBALLRACE_VISUAL_QA: '1', SUPABASE_URL: 'http://127.0.0.1:59990' })).toBe(true);
  });
});
