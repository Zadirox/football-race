/**
 * Серверный дополнительный фильтр существующего anti-duplicate.
 * Источник истины: уже доставленная ICONS-квитанция и реальное владение.
 * Никаких записей, клиентских флагов, имени получателя или конкретной карты.
 */
export type GuardQuery = <T>(strings: TemplateStringsArray, ...values: any[]) => Promise<T>;
export type IdentityRow = {
 id:string; player_id:string|null; external_player_id:string|null; player_slug:string|null;
 set_kind:string; club_slug:string|null; national_team_name:string|null;
 reference_player_name:string|null;
};
export type ProviderMapping = {
 internal_player_key:string; canonical_player_key:string|null; provider:string;
 provider_player_id:string; status:string;
};
const trusted = (s:string) => s==='confirmed'||s==='auto_confirmed';
const clean = (v:string|null|undefined) => v?.trim() || null;
// Exact reproduction of the existing B85 bonus2/build_mapping.mjs internal-key encoder.
// Only the canonical players and national_teams reference rows are inputs, not card display text.
// Keys must match confirmed mappings and remain unambiguous. No approximate names, no fuzzy matching.
const CYR:Record<string,string>={'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'kh','ц':'ts','ч':'ch','ш':'sh','щ':'shch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya'};
const LAT:Record<string,string>={'ø':'o','æ':'ae','å':'a','ß':'ss','ð':'d','þ':'th','ł':'l','ı':'i','đ':'d','ħ':'h','œ':'oe'};
function slug(v:string) {
 return v.replace(/[А-Яа-яЁё]/g,c=>CYR[c]??CYR[c.toLowerCase()]??c)
 .normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[øæåßðþłıđħœØÆÅÐÞŁİĐĦŒ]/g,c=>LAT[c.toLowerCase()]??c)
 .toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
}
function internalKey(row:IdentityRow):string|null {
 if(row.set_kind==='club'&&clean(row.club_slug)&&clean(row.player_slug))return 'club:'+row.club_slug+':'+row.player_slug;
 if(row.set_kind==='national'&&row.player_id&&row.national_team_name&&row.reference_player_name){
  const t=slug(row.national_team_name),p=slug(row.reference_player_name);
  if(t&&p)return 'nation:'+t+':'+p;
 }
 return null;
}
export function buildIdentityGroups(rows:IdentityRow[], mappings:ProviderMapping[]):Map<string,string>{
 const parent=new Map(rows.map(r=>[r.id,r.id]));
 const root=(id:string):string=>{let p=parent.get(id)!;while(p!==parent.get(p)!){p=parent.get(p)!}return p};
 const union=(a:string,b:string)=>{const x=root(a),y=root(b);if(x!==y)parent.set(y,x)};
 const tokenOwner=new Map<string,string>();
 const add=(id:string,token:string)=>{const old=tokenOwner.get(token);if(old)union(old,id);else tokenOwner.set(token,id)};
 // Existing stable ID first; external ID namespaced by set kind, not name or rating.
 // A provider key cannot be used if the catalog key resolves to conflicting canonical player UUIDs.
 const keyRows=new Map<string,IdentityRow[]>();
 const externalRows=new Map<string,IdentityRow[]>();
 for(const r of rows){
  if(r.player_id)add(r.id,'pid:'+r.player_id);
  if(clean(r.external_player_id)){const t='ext:'+r.set_kind+':'+r.external_player_id;externalRows.set(t,[...(externalRows.get(t)??[]),r])}
  const k=internalKey(r);if(k)keyRows.set(k,[...(keyRows.get(k)??[]),r]);
 }
 for(const [key,rs] of externalRows){
  const ids=new Set(rs.map(r=>r.player_id).filter(Boolean));
  if(ids.size<=1)for(const r of rs)add(r.id,key);
 }
 const byKey=new Map<string,ProviderMapping[]>();
 for(const m of mappings)if(trusted(m.status)&&clean(m.provider)&&clean(m.provider_player_id)){
  byKey.set(m.internal_player_key,[...(byKey.get(m.internal_player_key)??[]),m]);
 }
 for(const [k,rs] of keyRows){
  const ids=new Set(rs.map(r=>r.player_id).filter(Boolean));
  if(ids.size>1)continue;
  const records=byKey.get(k)??[];
  const byProvider=new Map<string,Set<string>>();
  for(const m of records){const s=byProvider.get(m.provider)??new Set<string>();s.add(m.provider_player_id);byProvider.set(m.provider,s)}
  if([...byProvider.values()].some(s=>s.size!==1))continue;
  const canon=new Set(records.map(m=>clean(m.canonical_player_key)).filter((v):v is string=>!!v));
  // Disagreement in canonical identity is fail-closed for this mapping, not a fuzzy match.
  if(canon.size>1)continue;
  for(const r of rs){
   for(const [provider,pids] of byProvider)for(const pid of pids)add(r.id,'provider:'+provider+':'+pid);
   for(const key of canon)add(r.id,'canonical:'+key);
  }
 }
 return new Map(rows.map(r=>[r.id,root(r.id)]));
}
export function deliveredTransferExclusions(rows:IdentityRow[], mappings:ProviderMapping[], deliveredTemplateIds:readonly string[], actuallyOwnedTemplateIds:readonly string[]):Set<string>{
 const groups=buildIdentityGroups(rows,mappings);
 const owned=new Set(actuallyOwnedTemplateIds.map(id=>groups.get(id)).filter(Boolean));
 const excluded=new Set(deliveredTemplateIds.map(id=>groups.get(id)).filter(k=>!!k&&owned.has(k)));
 return new Set(rows.filter(r=>excluded.has(groups.get(r.id))).map(r=>r.id));
}
/**
 * Serialize pack pool reads and the two Secret Wish claim transactions for this profile.
 * MUST be called inside a transaction before touching pack grant/claim rows.
 * Same profile only; no global lock; transaction-scoped, reentrant.
 */
export async function lockDreamTransferPackScope(tx:GuardQuery,profileId:string):Promise<void>{
 await tx`select pg_advisory_xact_lock(hashtextextended('footballrace:dream-transfer-pack:' || ${profileId}::uuid::text,0))`;
}
/** Call after the lock, not outside tx or during speculative plan construction. */
export async function readDreamTransferPackExclusions(tx:GuardQuery,profileId:string):Promise<Set<string>>{
 const [schema]=await tx<{gifts:boolean;grants:boolean;provider:boolean}[]>`
 select to_regclass('public.secret_wish_gifts') is not null as gifts,
        to_regclass('public.secret_wish_icon_grants') is not null as grants,
        to_regclass('public.player_provider_identities') is not null as provider
 `;
 if(!schema?.gifts||!schema.grants)return new Set();
 // Receipt is written in the same commit as actual grant; a sealed/pending plan is not a grant.
 const receipts=await tx<{card_id:string}[]>`
 select distinct c.id::text as card_id
 from public.secret_wish_gifts g
 join public.cards c on c.id::text=g.plan->>'playerId'
 join public.secret_wish_icon_grants i on i.gift_id=g.gift_id and i.profile_id=g.profile_id
 join public.card_instances ci on ci.id=i.card_instance_id and ci.owner_id=g.profile_id
 where g.profile_id=${profileId}::uuid and g.campaign_id='secret-wish-2027'
 and g.delivered_at is not null and g.delivery_receipt='icons:' || g.gift_id::text
 and g.plan->>'category'='icons'
 `;
 if(!receipts.length)return new Set();
 const owned=await tx<{card_id:string}[]>`
 select distinct card_id::text as card_id from public.card_instances
 where owner_id=${profileId}::uuid
 `;
 if(!owned.length)return new Set();
 const {cards,mappings}=await readIdentityCatalog(tx,schema.provider);
 return deliveredTransferExclusions(cards,mappings,receipts.map(x=>x.card_id),owned.map(x=>x.card_id));
}
async function readIdentityCatalog(tx:GuardQuery,hasProvider:boolean):Promise<{cards:IdentityRow[];mappings:ProviderMapping[]}> {
 const cards=await tx<IdentityRow[]>`
 select c.id::text as id,c.player_id::text as player_id,c.external_player_id,
 c.player_slug,cs.kind as set_kind,cl.slug as club_slug,
 nt.name as national_team_name,p.name as reference_player_name
 from public.cards c join public.card_sets cs on cs.id=c.set_id
 left join public.clubs cl on cl.id=c.club_id
 left join public.national_teams nt on nt.id=c.national_team_id
 left join public.players p on p.id=c.player_id
 `;
 // Older B2 draft did not have canonical_player_key. to_jsonb supports both
 // contracts without reading optional columns by name. Shared provider ID is still canonical.
 const mappings=hasProvider?await tx<ProviderMapping[]>`
 select i.internal_player_key,to_jsonb(i)->>'canonical_player_key' as canonical_player_key,
 i.provider,i.provider_player_id,i.status
 from public.player_provider_identities i where i.status in ('confirmed','auto_confirmed')
 `: [];
 return {cards,mappings};
}
/** Reuse the same catalog identity in the existing transfer choice policy. */
export async function readDreamTransferIdentityGroups(tx:GuardQuery):Promise<Map<string,string>>{
 const [schema]=await tx<{provider:boolean}[]>`select to_regclass('public.player_provider_identities') is not null as provider`;
 const {cards,mappings}=await readIdentityCatalog(tx,!!schema?.provider);
 return buildIdentityGroups(cards,mappings);
}
/** Inside the locked delivery transaction, recheck after the immutable plan
 * was committed. If a pack won the race earlier, reuse the existing instance
 * for the cosmetic entitlement, never issue a second card. */
export async function findOwnedDreamTransferInstance(tx:GuardQuery,profileId:string,seasonId:string,templateId:string):Promise<{instance_id:string;card_id:string}|null>{
 const owned=await tx<{instance_id:string;card_id:string}[]>`
 select id::text as instance_id,card_id::text as card_id
 from public.card_instances
 where owner_id=${profileId}::uuid and season_id=${seasonId}::uuid
 order by created_at asc,id asc
 `;
 const exact=owned.find(r=>r.card_id===templateId);if(exact)return exact;
 if(!owned.length)return null;
 const groups=await readDreamTransferIdentityGroups(tx),target=groups.get(templateId);
 if(!target)return null;
 return owned.find(r=>groups.get(r.card_id)===target)??null;
}
export function filterDreamTransferPackTemplates<T extends {id:string}>(templates:readonly T[],excluded:ReadonlySet<string>):T[]{
 return templates.filter(card=>!excluded.has(card.id));
}
