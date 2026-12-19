import { describe, expect, it } from 'vitest';
import { findLockerItem, firstLockerItem, LOCKER_FAMILIES, LOCKER_ITEMS } from '@/components/winter-identity/catalog';

describe('Captain Locker visual collection', () => {
  it('keeps the approved six models by family, six trails, and seven auras', () => {
    expect(LOCKER_FAMILIES.map(family => LOCKER_ITEMS.filter(item => item.family === family.id).length)).toEqual([6, 6, 6, 7]);
    expect(new Set(LOCKER_ITEMS.map(item => item.id)).size).toBe(25);
    expect(LOCKER_ITEMS.filter(item => item.kind === 'model').every(item => item.url.startsWith('/art/cosmetics/v6/'))).toBe(true);
    expect(firstLockerItem().id).toBe('token-01');
  });
  it('only resolves a visual receipt for an exact catalog ID', () => {
    expect(findLockerItem(undefined)).toBeUndefined();
    expect(findLockerItem('unapproved')).toBeUndefined();
    expect(findLockerItem('dice-absolute-zero')).toMatchObject({ kind: 'model', family: 'dice' });
    expect(findLockerItem('christmas-thief')).toMatchObject({ kind: 'effect', family: 'auras', effect: 'christmas-thief' });
  });
});
