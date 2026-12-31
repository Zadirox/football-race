import 'server-only';
import {db} from '@/lib/db';
import {readDreamTransferIdentityGroups,type GuardQuery} from '@/lib/repo/dream-transfer-pack-guard';
import path from 'node:path';
import {readFile} from 'node:fs/promises';
import type {Sql, TransactionSql} from 'postgres';
import type {OwnedCardView} from '@/lib/types';
import {getSecretArtDescriptor,type Binding,type SecretDescriptor} from './secret-art.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
// The binding and artwork live in a private external directory, outside Git and public.
export async function loadSecretTransferRuntime(){
 const root=process.env.FR_DREAM_TRANSFER_SECRET_DIRECTORY?.trim();
 if(!root||!path.isAbsolute(root))return null;
 try{
  const binding:Binding=JSON.parse(await readFile(path.join(root,'binding.json'),'utf8'));
  if(!uuid.test(binding.templateId)||!/^[A-Za-z0-9_-]{24,64}$/.test(binding.assetKey))return null;
  return {binding,assetRoot:path.join(root,'assets')};
 }catch{return null}
}
export async function confirmedSecretGrant(profileId:string,binding:Binding,instanceId?:string,sql:Sql|TransactionSql=db()):Promise<boolean>{
 const recipient=process.env.FR_DREAM_TRANSFER_SECRET_RECIPIENT_ID?.trim();
 if(!recipient||!uuid.test(recipient)||recipient.toLowerCase()!==profileId.toLowerCase())return false;
 if(instanceId!==undefined&&!uuid.test(instanceId))return false;
 try{
  const [row]=await sql<{card_id:string}[]>`
   select ci.card_id from public.secret_wish_gifts g
   join public.secret_wish_icon_grants i on i.gift_id=g.gift_id and i.profile_id=g.profile_id
   join public.card_instances ci on ci.id=i.card_instance_id and ci.owner_id=g.profile_id
   where g.campaign_id='secret-wish-2027' and g.profile_id=${profileId}::uuid and g.slot='incoming'
    and g.delivered_at is not null and g.delivery_receipt='icons:' || g.gift_id::text
    and g.plan->>'category'='icons' and g.plan->>'playerId'=${binding.templateId}
    and (${instanceId??null}::uuid is null or ci.id=${instanceId??null}::uuid)
  `;
  if(!row)return false;
  if(row.card_id===binding.templateId)return true;
  const identities=await readDreamTransferIdentityGroups(sql as unknown as GuardQuery);
  const target=identities.get(binding.templateId);
  return !!target&&identities.get(row.card_id)===target;
 }catch{return false}
}
/** Apply only to an existing server-confirmed ChristmasIcon view after actual claim. */
type TransferCard=Pick<OwnedCardView,'id'|'instanceId'|'playerName'|'clubName'|'rating'|'rarity'|'position'|'setKind'|'christmasIcon'>;
export async function decorateConfirmedDreamTransferCard<T extends TransferCard>(profileId:string,card:T,sql?:Sql|TransactionSql):Promise<T & {christmasIcon?: NonNullable<T['christmasIcon']> & {dreamTransferArt?:SecretDescriptor}}> {
 type Output=T & {christmasIcon?: NonNullable<T['christmasIcon']> & {dreamTransferArt?:SecretDescriptor}};
 if(!card.christmasIcon||!card.instanceId)return card as Output;
 const runtime=await loadSecretTransferRuntime();
 if(!runtime||card.id!==runtime.binding.templateId)return card as Output;
 const {binding}=runtime;
 if(!await confirmedSecretGrant(profileId,binding,card.instanceId,sql))return card as Output;
 const descriptor=getSecretArtDescriptor(binding,card,{confirmedEntitlement:true,identityRevealed:true,specificGrant:true});
 return descriptor?{...card,christmasIcon:{...card.christmasIcon,dreamTransferArt:descriptor}} as Output:card as Output;
}
