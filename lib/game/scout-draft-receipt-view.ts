import { z } from 'zod';
import { scoutDraftShape } from './scout-draft-public-shape';
import type { TriumphChestReceiptView } from './triumph-chests';

export const scoutOpaqueId = z.string().regex(/^[A-Za-z0-9_-]{1,120}$/);
export const scoutLabel = z.string().trim().min(1).max(64);
export const scoutRoleGroup = z.enum(['GK','DEF','MID','FWD']);

const nationalSlug = /^[A-Za-z0-9А-Яа-яЁё]+(?:[-_][A-Za-z0-9А-Яа-яЁё]+)*$/u;
const localPortrait = /^\/cards\/(?:[A-Za-z0-9А-Яа-яЁё_-]+\/)*[A-Za-z0-9А-Яа-яЁё_-][A-Za-z0-9А-Яа-яЁё_.-]*\.(?:webp|png|jpe?g)$/iu;

/** Published card art is local; canonical national folders can be Cyrillic. */
export function safeScoutPortrait(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.length <= 260 && localPortrait.test(value) ? value : null;
}

const card = z.object({
  id:scoutOpaqueId, setId:scoutOpaqueId, playerName:scoutLabel, nationalTeam:scoutLabel,
  nationalTeamSlug:z.string().nullish().transform(value => value && value.length<=120 && nationalSlug.test(value) ? value : null),
  clubId:scoutOpaqueId.nullish(), clubName:scoutLabel.nullish(), setKind:z.enum(['club','national']),
  roleGroup:scoutRoleGroup, position:scoutLabel.nullable(), rarity:z.enum(['common','rare','epic','legend']),
  rating:z.number().int().min(1).max(99), photoUrl:z.string().nullish().transform(safeScoutPortrait),
});
const full = z.object({collection:z.enum(['club','national']), cards:z.array(card).min(1).max(5)});
const ids = z.array(scoutOpaqueId);
const unique = (values:readonly string[]) => new Set(values).size===values.length;

export function readConfirmedScout(receipt:TriumphChestReceiptView){
  if(receipt.family!=='scout_draft')return null;
  const p=ids.safeParse(receipt.details.picks), o=ids.safeParse(receipt.details.options), v=full.safeParse(receipt.details.presentation);
  if(!p.success||!o.success||!v.success)return null;
  const shape=scoutDraftShape(receipt.level,o.data.length);
  if(!shape||p.data.length!==shape.picks||v.data.cards.length!==o.data.length||!unique(p.data)||!unique(o.data)||!unique(v.data.cards.map(x=>x.id))||
    !p.data.every(x=>o.data.includes(x))||v.data.cards.some(x=>x.setKind!==v.data.collection||!o.data.includes(x.id)))return null;
  const byId=new Map(v.data.cards.map(card=>[card.id,card]));
  return {picks:p.data,cards:o.data.map(x=>byId.get(x)!)};
}
