'use server';
import {db} from '@/lib/db';
import {invalidateSeasonSnapshotCache} from '@/lib/repo/season';
import {getViewer} from '@/lib/auth/session';
import {hasDatabase} from '@/lib/env';
import {AppError,isAppError} from '@/lib/errors';
import {z} from 'zod';
import {claimSecretWishWithDelivery,prepareSecretWishDraw,readSecretWish,revealSecretWishRecipient,revealSecretWishSender,saveSecretWishLetter,secretWishDiagnostics} from '@/lib/repo/secret-wish';
import {issueSecretWishReceipt} from '@/lib/secret-wish/grants';
import {resolveSecretWishPlan} from '@/lib/secret-wish/supply';
import type {WishView} from '@/lib/secret-wish/model';
export type SecretWishResult<T=WishView>={ok:true;data:T}|{ok:false;message:string;code?:string};
function failure(error:unknown):SecretWishResult<never>{if(isAppError(error))return {ok:false,code:error.code,message:error.message};if(error instanceof z.ZodError)return {ok:false,code:'INVALID_INPUT',message:'Проверь данные письма.'};if(error instanceof Error&&/^(Приём писем|Подарки откроются|Проверь данные|Письмо не должно|Напиши хотя бы|Футболист недоступен|Выбери|Коллекция уже|Выбранного)/u.test(error.message))return {ok:false,code:'INVALID_INPUT',message:error.message};console.error('ART-12 operation failed');return {ok:false,code:'CONFLICT_RETRY',message:'Не удалось выполнить действие. Повтори попытку.'};}
async function viewer(admin=false){if(process.env.ART12_SECRET_WISH_ENABLED!=='true'||!hasDatabase())throw new AppError('FORBIDDEN','Волшебная почта сейчас недоступна.');const v=await getViewer();if(!v)throw new AppError('AUTH_REQUIRED');if(v.role==='spectator'||(admin&&v.role!=='admin'))throw new AppError('FORBIDDEN');return v;}
const collection=z.enum(['divinity','singularity','rebirth']);
const letter=z.object({category:z.enum(['icons','jackpot','gold','collection','miracle']),text:z.string().max(4000),playerId:z.uuid().optional(),collection:collection.optional(),submitted:z.boolean()}).strict();
const selection=z.object({playerId:z.uuid().optional(),collection:collection.optional()}).strict();
export async function getMySecretWishAction():Promise<SecretWishResult>{try{const v=await viewer();return {ok:true,data:await readSecretWish(db(),v.profileId)};}catch(e){return failure(e);}}
export async function revealMySecretWishRecipientAction():Promise<SecretWishResult>{try{const v=await viewer();return {ok:true,data:await db().begin(tx=>revealSecretWishRecipient(tx,v.profileId))};}catch(e){return failure(e);}}
export async function saveMySecretWishLetterAction(input:unknown):Promise<SecretWishResult>{try{const v=await viewer();const a=z.object({kind:z.enum(['own','other']),letter}).strict().parse(input);return {ok:true,data:await db().begin(tx=>saveSecretWishLetter(tx,v.profileId,a.kind,a.letter))};}catch(e){return failure(e);}}
export async function claimMySecretWishGiftAction(input:unknown):Promise<SecretWishResult> {
 try {
  const v=await viewer();
  const args=z.object({slot:z.enum(['own','incoming']),selection:selection.optional()}).strict().parse(input);
  if (process.env.ART12_SECRET_WISH_DELIVERY_ENABLED!=='true') throw new AppError('DELIVERY_PENDING','Выдача подарков временно приостановлена.');
  const result=await claimSecretWishWithDelivery(db(),v.profileId,args.slot,args.selection,issueSecretWishReceipt,undefined,resolveSecretWishPlan);
  if (result.pending) throw new AppError('DELIVERY_PENDING','Право на подарок сохранено. Выдача ожидает проверки.');
  invalidateSeasonSnapshotCache();
  return {ok:true,data:result.view};
 } catch(error) { return failure(error); }
}
export async function revealMySecretWishSenderAction():Promise<SecretWishResult>{try{const v=await viewer();return {ok:true,data:await db().begin(tx=>revealSecretWishSender(tx,v.profileId))};}catch(e){return failure(e);}}
export async function prepareSecretWishDrawAction(input:unknown):Promise<SecretWishResult<{participants:number;lockedAt:number}>>{try{await viewer(true);const a=z.object({profileIds:z.array(z.uuid()).min(2).max(500)}).strict().parse(input);return {ok:true,data:await db().begin(tx=>prepareSecretWishDraw(tx,a.profileIds))};}catch(e){return failure(e);}}
export async function prepareLateSecretWishDrawAction(input:unknown):Promise<SecretWishResult<{participants:number;lockedAt:number}>> {
 try {
  if (process.env.ART12_SECRET_WISH_LATE_DRAW_ENABLED!=='true') throw new AppError('FORBIDDEN');
  const admin=await viewer(true);
  const {profileIds}=z.object({profileIds:z.array(z.uuid()).min(2).max(500)}).strict().parse(input);
  return {ok:true,data:await db().begin(tx=>prepareSecretWishDraw(tx,profileIds,undefined,admin.profileId))};
 } catch(error) { return failure(error); }
}
export async function secretWishDiagnosticsAction():Promise<SecretWishResult<Awaited<ReturnType<typeof secretWishDiagnostics>>>>{try{await viewer(true);return {ok:true,data:await secretWishDiagnostics(db())};}catch(e){return failure(e);}}
