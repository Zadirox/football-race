/** Seeded RNG (mulberry32) for reproducible simulations. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickWeighted<T>(rng: () => number, items: Array<{ key: T; weight: number }>): T {
  const total = items.reduce((s, it) => s + it.weight, 0);
  if (total <= 0) throw new Error('pickWeighted: total weight must be > 0');
  let r = rng() * total;
  for (const it of items) {
    r -= it.weight;
    if (r < 0) return it.key;
  }
  return items[items.length - 1]!.key;
}

export function intRange(rng: () => number, min: number, max: number): number {
  // inclusive min..max
  return Math.floor(rng() * (max - min + 1)) + min;
}
