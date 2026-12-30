import type { WishCategory, WishCollection, WishSlot } from './model';

export type AuditStatus = 'missing' | 'draft' | 'sent' | 'hidden';
export type AuditCard = {
  /** Internal canonical identity, never sent to client. */
  key: string;
  name: string;
  club: string | null;
  rating: number | null;
  rarity: string;
  active: boolean;
  owned: boolean;
};
export type AuditRawLetter = {
  status: AuditStatus;
  category: WishCategory | null;
  collection: WishCollection | null;
  updatedAt: string | null;
  card: AuditCard | null;
};
export type AuditLetter = Pick<AuditRawLetter,'status'|'category'|'collection'|'updatedAt'> & {
  card: Omit<AuditCard,'key'> | null;
};
export type AuditIssue = 'same_player'|'same_collection'|'own_invalid_card'|'incoming_invalid_card'|'own_already_owned'|'incoming_already_owned'|'spectator'|'no_same_rarity_alternative';
export type OrganizerIncoming = {category:WishCategory;potentialConflict:boolean};
export type AuditRawRow = {
  profileId: string;
  nickname: string;
  role: string;
  own: AuditRawLetter;
  incoming: AuditRawLetter;
  outgoingStatus: Exclude<AuditStatus,'hidden'>;
  sameRarityAlternates: number | null;
  organizerIncoming?: OrganizerIncoming | null;
};
export type AuditRow = {
  profileId: string;
  nickname: string;
  own: AuditLetter;
  incoming: AuditLetter;
  outgoingStatus: AuditRawRow['outgoingStatus'];
  issues: AuditIssue[];
  sameRarityAlternates: number | null;
  organizerIncoming?: OrganizerIncoming;
};
export type AuditSnapshot = {
  now: string;
  campaignEnabled: boolean;
  applicationEnabled: boolean;
  rosterLockedAt: string | null;
  submitted: number;
  expected: number;
  rows: AuditRow[];
};

function cleanLetter(letter: AuditRawLetter): AuditLetter {
  // Draft data and canonical keys must not be sent to a client. Materialize
  // the allowed fields explicitly instead of spreading a database row.
  const {status} = letter;
  if(status !== 'sent') return {status,category:null,collection:null,updatedAt:null,card:null};
  const card = letter.card;
  return {status, category:letter.category,collection:letter.collection,updatedAt:letter.updatedAt,
    card:card ? {name:card.name,club:card.club,rating:card.rating,rarity:card.rarity,active:card.active,owned:card.owned} : null};
}
export function projectAuditRow(row: AuditRawRow, actorId: string): AuditRow {
  const own = cleanLetter(row.own);
  const hidden = row.profileId.toLowerCase() === actorId.toLowerCase();
  const incoming = cleanLetter(hidden ? {status:'hidden',category:null,collection:null,updatedAt:null,card:null} : row.incoming);
  const issues: AuditIssue[] = [];
  let sameRarityAlternates: number | null = null;
  if (row.role === 'spectator') issues.push('spectator');
  if (own.status === 'sent' && own.category === 'icons') {
    if (!own.card?.active) issues.push('own_invalid_card');
    if (own.card?.owned) issues.push('own_already_owned');
  }
  if (incoming.status === 'sent' && incoming.category === 'icons') {
    if (!incoming.card?.active) issues.push('incoming_invalid_card');
    if (incoming.card?.owned) issues.push('incoming_already_owned');
  }
  if (!hidden && own.status === 'sent' && incoming.status === 'sent') {
    if (own.category === 'icons' && incoming.category === 'icons' && row.own.card?.key && row.own.card.key === row.incoming.card?.key) {
      issues.push('same_player');
      if(Number.isSafeInteger(row.sameRarityAlternates) && row.sameRarityAlternates!>=0){sameRarityAlternates=row.sameRarityAlternates;if(sameRarityAlternates===0)issues.push('no_same_rarity_alternative');}
    }
    if (own.category === 'collection' && incoming.category === 'collection' && own.collection && own.collection === incoming.collection) issues.push('same_collection');
  }
  const preview = hidden && row.role==='admin' ? row.organizerIncoming : undefined;
  return {profileId:row.profileId,nickname:row.nickname,own,incoming,outgoingStatus:row.outgoingStatus,issues,sameRarityAlternates,
    ...(preview?{organizerIncoming:{category:preview.category,potentialConflict:preview.potentialConflict}}:{})};
}

/** A privileged audit is not a way to open the organizer's own incoming slot. */
export function mayReadAuditBody(actorId: string, recipientId: string, slot: WishSlot): boolean {
  return slot === 'own' || actorId.toLowerCase() !== recipientId.toLowerCase();
}
