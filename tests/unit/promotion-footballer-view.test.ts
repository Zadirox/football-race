import { expect, test } from 'vitest';
import { promotionFootballerFor } from '@/components/winter-promotions/promotion-footballer-contract';
import { promotionQaFootballer } from '@/components/winter-promotions/promotion-footballer-qa';

test('confirmed footballer binds only to its promotion receipt, never to a case or QA fixture', () => {
  const local = promotionQaFootballer('legend');
  const result = { ...local, source: 'server-confirmed', receiptId: 'promotion-record-1' } as const;
  const receipt = { kind: 'promotion', receiptId: 'promotion-record-1' } as const;
  expect(promotionFootballerFor(receipt, result)).toBe(result);
  expect(promotionFootballerFor({ ...receipt, kind: 'briefcase' }, result)).toBeNull();
  expect(promotionFootballerFor({ ...receipt, receiptId: 'another-record' }, result)).toBeNull();
  expect(promotionFootballerFor(receipt, undefined)).toBeNull();
  // Fail closed on data from JavaScript as well as typed callers.
  expect(promotionFootballerFor(receipt, { ...result, ...local } as unknown as typeof result)).toBeNull();
});
