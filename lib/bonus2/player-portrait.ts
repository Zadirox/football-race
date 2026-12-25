import portraitCatalog from '@/app/(game)/analytics/art9-team-portraits.json';
import { nameTokens, sortedTokenKey } from './name-match';

export type PortraitCatalog = Record<string, string[]>;
export type PortraitLookupInput = {
  canonicalPlayerId?: string | null;
  playerName: string;
  teamName?: string | null;
  position?: string | null;
};

const catalog = portraitCatalog as PortraitCatalog;

export function portraitSlug(playerName: string): string {
  return nameTokens(playerName).join('-');
}

function sortedPortraitSlug(playerName: string): string {
  const key = sortedTokenKey(playerName);
  return key ? key.split(' ').join('-') : '';
}

function uniqueSlugFromName(playerName: string): string | null {
  const slug = portraitSlug(playerName);
  if (slug && Object.hasOwn(catalog, slug)) return slug;
  const sorted = sortedPortraitSlug(playerName);
  if (sorted && sorted !== slug && Object.hasOwn(catalog, sorted)) return sorted;
  return null;
}

/**
 * Resolve an existing game-card portrait for a player.
 *
 * Priority: confirmed canonical identity (caller passes canonicalPlayerId) + exact
 * normalized name match against the full game catalog (club + national assets).
 * Portrait is independent from the team/nation the player played for.
 * Returns null when no unambiguous existing asset is found (never guesses).
 */
export function resolvePlayerPortrait(input: PortraitLookupInput): string | null {
  // canonicalPlayerId confirms identity but asset mapping is by normalized name.
  // We only return an existing catalog asset (no fuzzy/wrong-player guess).
  const _canonical = (input.canonicalPlayerId ?? '').trim();
  void _canonical;
  const slug = uniqueSlugFromName(input.playerName);
  if (!slug) return null;
  const options = catalog[slug] ?? [];
  if (options.length === 0) return null;
  // Deterministic: catalog is pre-sorted (club first, then alpha). Do not depend on teamName.
  return options[0] ?? null;
}

export function resolvePlayerPortraitBySlug(slug: string | null | undefined): string | null {
  if (!slug) return null;
  const options = Object.hasOwn(catalog, slug) ? (catalog[slug] ?? []) : [];
  return options[0] ?? null;
}

export function hasCatalogPortrait(playerName: string): boolean {
  return uniqueSlugFromName(playerName) !== null;
}

export function getPortraitCatalogEntries(): PortraitCatalog {
  return catalog;
}
