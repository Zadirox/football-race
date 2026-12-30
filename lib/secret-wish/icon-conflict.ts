import type { WishGift, WishLetter, WishPlayer, WishSlot, WishRewardLine } from './model';

/** Server-only input from authoritative card templates; never accept from client.
 * All keys are canonical footballer identifiers, not card instance IDs. */
export type IconIdentity = Readonly<Record<string, string>>;
export type IconChoicePolicy = {
  fixedPlayerId?: string;
  eligiblePlayerIds: string[];
  replacementRarity?: string;
  block?: 'NO_ALTERNATIVES' | 'UNRESOLVED_TEMPLATE';
  forbiddenBonusKeys: string[];
  ownedKeys: string[];
  ownedTemplateIds: string[];
  /** If the next unopened gift needs a replacement, a bonus pair must leave at least one. */
  mustLeaveAlternativeKeys: string[];
};
export interface IconPolicyInput {
  slot: WishSlot;
  own?: WishLetter | null;
  incoming?: WishLetter | null;
  players: readonly WishPlayer[];
  ownedIds: readonly string[];
  prior?: WishGift;
  identities: IconIdentity;
}
function requested(l?: WishLetter | null) { return l?.submitted && l.category === 'icons' ? l.playerId : undefined; }
function key(id: string, identities: IconIdentity) { return identities[id] ?? id; }
export function giftPlayerKeys(gift: WishGift | undefined, identities: IconIdentity): string[] {
  if (!gift) return [];
  const ids = [gift.playerId, ...gift.rewards.filter(r => r.kind === 'player' || r.kind === 'icon').map(r => r.playerId)];
  return [...new Set(ids.filter((id): id is string => !!id).map(id => key(id, identities)))];
}
/** Both letters are read AFTER midnight under the same per-profile claim lock.
 * Own preference reserves the canonical player, no matter which gift opens first.
 * Committed plans are immutable; the caller must bypass policy for existing plans. */
export function buildIconChoicePolicy(input: IconPolicyInput): IconChoicePolicy {
  const {slot, own, incoming, players, identities, prior} = input;
  const ownId = requested(own), incomingId = requested(incoming);
  const targetId = slot === 'own' ? ownId : incomingId;
  const otherId = slot === 'own' ? incomingId : ownId;
  const ownKey = ownId ? key(ownId, identities) : undefined;
  const targetKey = targetId ? key(targetId, identities) : undefined;
  const otherKey = otherId ? key(otherId, identities) : undefined;
  const owned = new Set(input.ownedIds.map(id => key(id, identities)));
  const consumed = new Set(giftPlayerKeys(prior, identities));
  const forbidden = new Set([...owned, ...consumed]);
  if (ownKey) forbidden.add(ownKey);
  if (otherKey) forbidden.add(otherKey);
  if (targetKey) forbidden.add(targetKey);
  const result: IconChoicePolicy = {eligiblePlayerIds: [], forbiddenBonusKeys:[...forbidden], ownedKeys:[...owned], ownedTemplateIds:players.filter(p=>owned.has(key(p.id,identities))).map(p=>p.id), mustLeaveAlternativeKeys:[]};
  // Match exact active template. Missing/removed templates require operator review,
  // not silent rarity reassignment or automatic downgrade.
  const target = players.find(p => p.id === targetId);
  if (!target || !targetKey) return {...result, block:'UNRESOLVED_TEMPLATE'};
  const collision = consumed.has(targetKey) || (slot === 'incoming' && !!ownKey && ownKey === targetKey);
  if (!collision) {
    if(slot==='own'&&!prior&&otherKey===targetKey){
      result.mustLeaveAlternativeKeys=[...new Set(players.filter(p=>p.rarity===target.rarity&&!forbidden.has(key(p.id,identities))).map(p=>key(p.id,identities)))];
    }
    return {...result, fixedPlayerId:target.id};
  }
  // An alternative is always a new footballer of the exact same server rarity.
  const candidates = players.filter(p => p.rarity === target.rarity && !forbidden.has(key(p.id, identities)));
  const seen = new Set<string>();
  const eligible = candidates.filter(p => {const k=key(p.id, identities);if(seen.has(k))return false;seen.add(k);return true;}).map(p => p.id);
  return {...result, replacementRarity: target.rarity, eligiblePlayerIds: eligible, ...(!eligible.length?{block:'NO_ALTERNATIVES' as const}:{})};
}
/** Validate using server policy freshly computed inside claim transaction. */
export function chooseIconPlayer(policy: IconChoicePolicy, selected?: string): string {
  if (policy.block) throw Error('Выбери позже: сейчас нет подтверждённого подходящего футболиста.');
  if (policy.fixedPlayerId) {
    if (selected !== undefined && selected !== policy.fixedPlayerId) throw Error('Выбранного в письме футболиста нельзя заменить без конфликта.');
    return policy.fixedPlayerId;
  }
  if (!selected || !policy.eligiblePlayerIds.includes(selected)) throw Error('Выбери другого доступного футболиста той же редкости.');
  return selected;
}
/** Use in the actual production ICONS adapter's plan-construction step (not receipt replay).
 * Choose a club uniformly, then two distinct players uniformly without replacement.
 * Caller passes current server catalogue and all known/committed player identities.
 * No write, no fallback invented if no valid pair. This is intentionally opt-in. */
export function planUniqueIconBonusRows(input: {mainId:string; policy:IconChoicePolicy; players:readonly WishPlayer[]; identities:IconIdentity; randomIndex:(upperExclusive:number)=>number}): WishRewardLine[] {
  const forbidden = new Set([...input.policy.forbiddenBonusKeys, key(input.mainId,input.identities)]);
  const seen = new Set<string>(); const clubs = new Map<string,WishPlayer[]>();
  for(const p of input.players) { const k=key(p.id,input.identities);if(!p.club.trim()||forbidden.has(k)||seen.has(k))continue;seen.add(k);const arr=clubs.get(p.club)??[];arr.push(p);clubs.set(p.club,arr); }
  // A near-complete collection can have only one or two replacement players.
  // Never spend the last alternative as an ordinary bonus. Enumerate legal pairs
  // then choose a club uniformly; when unconstrained, pairs are uniform as before.
  const required=new Set(input.policy.mustLeaveAlternativeKeys);
  const options = [...clubs.values()].map(ps=>{const pairs:[WishPlayer,WishPlayer][]=[];for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++){const a=ps[i]!,b=ps[j]!;const used=[key(a.id,input.identities),key(b.id,input.identities)];if(!required.size||[...required].some(k=>!used.includes(k)))pairs.push([a,b]);}return pairs;}).filter(pairs=>pairs.length>0);
  if (!options.length) throw Error('Выбери позже: нет клуба с двумя доступными футболистами.');
  const index=(n:number)=>{const i=input.randomIndex(n);if(!Number.isInteger(i)||i<0||i>=n)throw Error('Invalid RNG index');return i;};
  const pairs=options[index(options.length)]!;
  const pair=pairs[index(pairs.length)]!;
  const [one,two]=index(2)===0?pair:[pair[1],pair[0]];
  return [one,two].map(p=>({kind:'player',label:p.name,amount:1,playerId:p.id}));
}
