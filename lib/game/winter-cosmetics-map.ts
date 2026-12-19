/** Renderer keys, not database inventory IDs. Writable only by a future server equip contract. */
export const WINTER_COSMETIC_KEYS = ['01', '02', '03', '04', '05', '06'] as const;
export type WinterCosmeticKey = typeof WINTER_COSMETIC_KEYS[number];
export type WinterMapCosmeticLoadout = Readonly<{
  token?: WinterCosmeticKey;
  dice?: WinterCosmeticKey;
  trail?: WinterCosmeticKey;
  aura?: WinterCosmeticKey;
}>;
const isKey = (value: unknown): value is WinterCosmeticKey =>
  typeof value === 'string' && WINTER_COSMETIC_KEYS.includes(value as WinterCosmeticKey);

/** Allowlisted presentation snapshot. The exclusive aura deliberately has no key here;
 * it continues to come from the server's equippedWinterAuraIds list. */
export function readWinterMapLoadout(raw: unknown): WinterMapCosmeticLoadout {
  if (!raw || typeof raw !== 'object') return {};
  const { token, dice, trail, aura } = raw as Record<string, unknown>;
  return { token: isKey(token) ? token : undefined, dice: isKey(dice) ? dice : undefined,
    trail: isKey(trail) ? trail : undefined, aura: isKey(aura) ? aura : undefined };
}

/** Ephemeral local QA palette; caller must use the server-gated QA flag.
 * Gives each visible player a different set, without modifying their snapshots. */
export function qaWinterMapLoadout(start: WinterCosmeticKey, index: number): WinterMapCosmeticLoadout {
  const offset = WINTER_COSMETIC_KEYS.indexOf(start) + index;
  const key = (n: number) => WINTER_COSMETIC_KEYS[(offset + n) % WINTER_COSMETIC_KEYS.length];
  return { token: key(0), dice: key(0), trail: key(1), aura: key(2) };
}

export function readWinterMapQaStart(value: string | null): WinterCosmeticKey | undefined {
  return isKey(value) ? value : undefined;
}
