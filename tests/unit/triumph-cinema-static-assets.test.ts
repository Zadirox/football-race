import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('approved Triumph cinema has its browser ESM runtime', () => {
  it.each([
    ['three.module.js', '104f56145899722094556490d787aae0617cc2fc3382f31df02d724ea1aee341'],
    ['three.core.js', '613e370f76638fdef83926642bf256dc9615684922de1ce1f63a8583e5d78578'],
  ])('ships the verified Phase C.2 %s byte-for-byte', (name, sha256) => {
    const file = new URL(`../../public/triumph-cinema/vendor/three/build/${name}`, import.meta.url);
    expect(createHash('sha256').update(readFileSync(file)).digest('hex')).toBe(sha256);
  });
});
