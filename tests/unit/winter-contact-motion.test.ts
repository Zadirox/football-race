import { contactPixel } from '@/components/winter-motion/contact-raster';
import { describe, expect, it } from 'vitest';
import { contactPhase } from '@/components/winter-motion/motion-phase';

describe('winter contact is a presentation of server-backed walking state', () => {
  it('only emits launch and landing on a real walking state edge', () => {
    expect(contactPhase(false, false)).toBe('idle');
    expect(contactPhase(false, true)).toBe('prepare');
    expect(contactPhase(true, true)).toBe('ride');
    expect(contactPhase(true, false)).toBe('settle');
  });
});

it('renders the same cooler launch and warmer expanding landing on software', () => {
  const warm = contactPixel(.486, .486, .55, true);
  const cool = contactPixel(.4667, .4667, 0, false);
  expect(warm[3]).toBeGreaterThan(0);
  expect(warm[0]).toBeGreaterThan(warm[2]);
  expect(cool[3]).toBeGreaterThan(0);
  expect(cool[2]).toBeGreaterThan(cool[0]);
  expect(contactPixel(.4, .4, 1, true)).toEqual([0, 0, 0, 0]);
});
