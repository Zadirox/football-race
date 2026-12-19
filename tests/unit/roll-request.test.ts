import { webcrypto } from 'node:crypto';
import { expect, test } from 'vitest';
import { createRollKey, parseUncertainRoll, ROLL_KEY_RE } from '@/lib/roll-request';

test('local HTTP creates valid stable retry identities without randomUUID', () => {
  const localHttpCrypto = { getRandomValues: webcrypto.getRandomValues.bind(webcrypto) };
  const idempotencyKey = createRollKey(localHttpCrypto);
  expect(idempotencyKey).toMatch(ROLL_KEY_RE);
  expect(idempotencyKey[14]).toBe('4');
  expect(idempotencyKey[19]).toMatch(/[89ab]/);
  expect(createRollKey(localHttpCrypto)).not.toBe(idempotencyKey);
  const request = { matchdayId: 'day-one', tier: 'wood', idempotencyKey };
  const raw = JSON.stringify(request);
  expect(parseUncertainRoll(raw, 'day-one')).toEqual(request);
  expect(parseUncertainRoll(raw, 'different-day')).toBeNull();
  expect(parseUncertainRoll(raw.replace('wood', 'invalid'), 'day-one')).toBeNull();
  expect(parseUncertainRoll('{bad', 'day-one')).toBeNull();
});
