import { describe, expect, it } from 'vitest';
import { DIE_REST, settleDie, tumbleDie } from '@/components/winter-cosmetics/roll-motion';

describe('winter cosmetic roll presentation', () => {
  it('starts on the presentation pose and keeps a bounded skid when waiting for a receipt', () => {
    expect(tumbleDie(0)).toEqual(DIE_REST);
    for (let t = 0; t < 180; t += .014) {
      const pose = tumbleDie(t);
      expect(Math.abs(pose.x)).toBeLessThanOrEqual(.23);
      expect(pose.y).toBeGreaterThanOrEqual(0);
      expect(pose.y).toBeLessThanOrEqual(.3);
    }
  });
  it('settles from the exact current animated pose, then stays stopped', () => {
    const current = tumbleDie(.789);
    const start = settleDie(current, 0);
    for (const key of Object.keys(current) as (keyof typeof current)[]) {
      expect(start[key]).toBeCloseTo(current[key]);
    }
    const end = settleDie(current, 15);
    expect(end.x).toBe(0);
    expect(end.y).toBe(0);
    expect(end.shadow).toBe(1);
    expect(Math.cos(end.rx)).toBeCloseTo(Math.cos(DIE_REST.rx));
    expect(Math.sin(end.ry)).toBeCloseTo(Math.sin(DIE_REST.ry));
  });
});
