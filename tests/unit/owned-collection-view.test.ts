import { describe, expect, it } from 'vitest';
import { asOwnedEquipmentId, fittingChoice, ownedCollectionItems } from '@/components/winter-identity/owned-collection-view';

const catalog = [
  { id: 'token-01', name: 'Фишка' }, { id: 'aura-01', name: 'Аура' }, { id: 'christmas-thief', name: 'Эксклюзив' },
];
describe('collection ownership boundary', () => {
  it('fails closed until the ownership snapshot arrives; does not show exclusive by default', () => {
    expect(ownedCollectionItems(catalog, undefined)).toEqual([]);
    expect(ownedCollectionItems(catalog, {ownedIds: []})).toEqual([]);
    expect(ownedCollectionItems(catalog, {ownedIds: ['aura-01']})).toEqual([catalog[1]]);
    expect(ownedCollectionItems(catalog, {ownedIds: ['christmas-thief']})).toEqual([catalog[2]]);
  });
  it('does not trust an injected selected ID, even if it is valid equipment', () => {
    expect(asOwnedEquipmentId('christmas-thief', catalog.slice(0, 1))).toBeUndefined();
    expect(asOwnedEquipmentId('token-01', catalog.slice(0, 1))).toBe('token-01');
  });
  it('limits fitting defaults and choices to allowed entries and preserves explicit no-effect', () => {
    const onlyOwned = catalog.slice(1,2);
    expect(fittingChoice(onlyOwned, undefined, 'christmas-thief')).toBe('');
    expect(fittingChoice(onlyOwned, 'christmas-thief', 'aura-01')).toBe('aura-01');
    expect(fittingChoice(onlyOwned, '', 'aura-01')).toBe('');
    expect(fittingChoice(onlyOwned, undefined, null, true)).toBe('aura-01');
    expect(fittingChoice([], 'token-01', 'token-01', true)).toBe('');
  });
});
