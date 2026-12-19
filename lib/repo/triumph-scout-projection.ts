import { createHmac } from 'node:crypto';
import { CLUB_COMPETITIONS, matchWhitelistClub } from '@/lib/data/club-phase';
import { AppError } from '@/lib/errors';
import { safeScoutPortrait } from '@/lib/game/scout-draft-receipt-view';
import { scoutDraftShape } from '@/lib/game/scout-draft-public-shape';
import type { CardRoleGroup, CardTemplateView } from '@/lib/types';

const publicId = /^[A-Za-z0-9_-]{1,120}$/;
const label = (raw: string | null | undefined) => {
  const clean = raw?.trim();
  return clean && clean.length <= 64 ? clean : undefined;
};
export type ScoutCardRow = {
  id: string; set_id: string; set_kind: CardTemplateView['setKind']; player_name: string;
  national_team_id: string | null; national_team_name: string | null; national_team_slug: string | null;
  nationality: string | null; club_id: string | null; club_name: string | null; club_slug: string | null;
  role_group: string | null; position: string | null; rating: number | string | null;
  photo_url: string | null; rarity: CardTemplateView['rarity'];
};
export type ScoutOption = {cardId: string; storedKey?: unknown};
const roles = new Set(['GK','DEF','MID','FWD']);
const roleGroup = (x: string | null) => roles.has(x ?? '') ? x as CardRoleGroup : null;

export function readScoutOptions(raw: unknown): ScoutOption[] {
  return Array.isArray(raw) ? raw.flatMap(o =>
    o && typeof o === 'object' && typeof o.cardId === 'string' && publicId.test(o.cardId)
      ? [{cardId: o.cardId, storedKey: o.optionKey}] : []
  ) : [];
}

/** Normalize only saved, identifiable options. Never draw a new card or infer missing picks. */
export function readSavedScoutOffer(offer: Record<string, unknown>, level: number) {
  const collection = offer.collection;
  if (collection !== 'club' && collection !== 'national') return null;
  // Old DB rows stored IDs under cards/pickCount; new rows store options/picks.
  // Never fall back to a second list when the authoritative options field is damaged.
  const legacy = !Object.hasOwn(offer, 'options');
  const source = legacy ? offer.cards : offer.options;
  const rawPicks = offer.picks ?? (legacy ? offer.pickCount : undefined);
  const picks = rawPicks === 1 || rawPicks === '1' ? 1 : rawPicks === 2 || rawPicks === '2' ? 2 : 0;
  if (!Array.isArray(source) || scoutDraftShape(level, source.length)?.picks !== picks) return null;
  const options = readScoutOptions(source);
  const ids = options.map(option => option.cardId);
  if (options.length !== source.length || new Set(ids).size !== ids.length ||
      ids.some(id => !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))) return null;
  return {collection, picks, options, legacy};
}

export function scoutOptionKey(chestId: string, option: ScoutOption, legacySecret?: string): string | null {
  if (typeof option.storedKey === 'string' && option.storedKey.length >= 16 && publicId.test(option.storedKey) &&
      option.storedKey !== option.cardId) return option.storedKey;
  // Old rows without saved keys still work without exposing a hash of a discoverable card ID.
  return legacySecret
    ? createHmac('sha256', legacySecret).update(`scout-option-v2\0${chestId}\0${option.cardId}`).digest('base64url').slice(0, 32)
    : null;
}

export function resolveScoutPickCardIds(options: ScoutOption[], chestId: string, modern: string[], legacy: string[], picks: number, secret?: string) {
  const invalid = () => new AppError('INVALID_INPUT', 'Выбери нужное число разных вариантов из этого драфта.');
  if (modern.length && legacy.length) throw invalid();
  const requested = modern.length ? modern : legacy;
  if (!Number.isInteger(picks) || picks < 1 || requested.length !== picks || new Set(requested).size !== picks) throw invalid();
  const byKey = new Map<string, string>();
  for (const o of options) {
    const key = modern.length ? scoutOptionKey(chestId, o, secret) : o.cardId;
    if (key == null) continue;
    if (byKey.has(key)) throw new AppError('CONFLICT', 'Пул драфта повреждён.');
    byKey.set(key, o.cardId);
  }
  const ids = requested.map(key => byKey.get(key));
  if (ids.some(x => !x) || new Set(ids).size !== picks) throw invalid();
  return ids as string[];
}

export function scoutCardClues(row: ScoutCardRow) {
  const group = roleGroup(row.role_group);
  if (!group) return undefined;
  if (row.set_kind === 'national') {
    const country = label(row.national_team_name) ?? label(row.nationality);
    return country ? {country, roleGroup: group} : undefined;
  }
  const entry = matchWhitelistClub(row.club_slug ?? row.club_name);
  const club = label(row.club_name) ?? entry?.nameRu;
  const league = CLUB_COMPETITIONS.find(x => x.kind === 'domestic_league' && x.key === entry?.leagueKey)?.title;
  return club && league ? {club, league, roleGroup: group} : undefined;
}

export function scoutCardPresentation(row: ScoutCardRow): CardTemplateView | null {
  const group = roleGroup(row.role_group);
  const nationalTeam = label(row.national_team_name) ?? label(row.club_name) ?? label(row.nationality);
  const rating = Number(row.rating);
  if (!group || !nationalTeam || !label(row.player_name) || !Number.isInteger(rating) || rating < 1 || rating > 99) return null;
  return {
    id: row.id, setId: row.set_id, setKind: row.set_kind, playerName: row.player_name.trim(),
    nationalTeam, nationalTeamSlug: row.national_team_slug, clubId: row.club_id,
    clubName: label(row.club_name) ?? null, roleGroup: group, position: label(row.position) ?? null,
    rating, rarity: row.rarity, photoUrl: safeScoutPortrait(row.photo_url),
  };
}

export function buildScoutPresentation(collection: unknown, order: string[], rows: ScoutCardRow[]) {
  if ((collection !== 'club' && collection !== 'national') || !order.length || new Set(order).size !== order.length) return undefined;
  const cardsById = new Map(rows.map(row => [row.id, row]));
  const cards: CardTemplateView[] = [];
  for (const id of order) {
    const row = cardsById.get(id);
    const card = row?.set_kind === collection ? scoutCardPresentation(row) : null;
    if (!card) return undefined;
    cards.push(card);
  }
  return {collection, cards};
}
