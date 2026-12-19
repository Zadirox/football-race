import { describe, expect, it } from 'vitest';
import {
  ATLAS_MAX_PIXELS, ATLAS_TURN_MS, atlasColumn, atlasDirection, atlasPose, atlasProgress, atlasSurfaceSize,
} from '@/components/map/atlas-motion';

describe('the map atlas leaf projection', () => {
  it('uses opposite physical turnover directions for the two authorized ways to browse', () => {
    expect(atlasDirection(1, 2)).toBe(1);
    expect(atlasDirection(2, 1)).toBe(-1);
  });

  it('keeps elapsed time bounded on an early RAF or return from the background', () => {
    expect(atlasProgress(-8)).toBe(0);
    expect(atlasProgress(ATLAS_TURN_MS / 2)).toBe(.5);
    expect(atlasProgress(ATLAS_TURN_MS * 10)).toBe(1);
  });

  it('begins flat and aligned to the game and ends entirely off-page', () => {
    const initial = atlasPose(0, 1440, 900);
    const finished = atlasPose(1, 1440, 900);
    expect(atlasColumn(.8, initial)).toEqual({ x: .8, z: 0, normal: 1 });
    expect(initial.opacity).toBe(1);
    expect(finished.hinge).toBeLessThan(0);
    expect(finished.opacity).toBe(0);
  });

  it('rolls through paper depth and shows a reverse normal without a rigid flip', () => {
    const middle = atlasPose(.53, 1440, 900);
    expect(atlasColumn(middle.hinge / 2, middle).z).toBe(0);
    const point = atlasColumn(middle.hinge + middle.radius, middle);
    const turned = atlasColumn(1, middle);
    expect(point.z).toBeGreaterThan(0);
    expect(turned.z).toBeGreaterThan(point.z);
    expect(turned.normal).toBeLessThan(0);
  });

  it('bounds backing pixels without inflating the portrait render with device DPR', () => {
    const wide = atlasSurfaceSize(2560, 1440, 3);
    const phone = atlasSurfaceSize(390, 844, 3);
    expect(wide.width * wide.height).toBeLessThanOrEqual(ATLAS_MAX_PIXELS);
    expect(phone.width).toBeLessThan(488);
    expect(phone.height).toBeLessThanOrEqual(1055);
  });
});
