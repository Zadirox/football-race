'use server';
import { z } from 'zod';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { hasDatabase } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import { readSecretWishAdminAudit, readSecretWishAuditBody } from '@/lib/repo/secret-wish-admin-audit';
import { mayReadAuditBody, type AuditSnapshot } from '@/lib/secret-wish/admin-audit';

type AuditResult<T> = {ok:true;data:T}|{ok:false;message:string;code:string};
async function admin() {
  const actor = await getViewer();
  if (!actor) throw new AppError('AUTH_REQUIRED');
  if (actor.role !== 'admin' || process.env.ART12_SECRET_WISH_ADMIN_AUDIT_ENABLED !== 'true') throw new AppError('FORBIDDEN','Аудит почты недоступен.');
  if (!hasDatabase()) throw new AppError('CONFIG_MISSING','Диагностика недоступна без базы данных.');
  return actor;
}
function failure(error:unknown): AuditResult<never> {
  if (isAppError(error)) return {ok:false,code:error.code,message:error.message};
  if (error instanceof z.ZodError) return {ok:false,code:'INVALID_INPUT',message:'Проверь данные запроса.'};
  // Do not log the database error/query because it may contain private content.
  console.error('ART-12 admin audit failed');
  return {ok:false,code:'CONFLICT_RETRY',message:'Не удалось получить сведения. Повтори попытку.'};
}
export async function getSecretWishAdminAuditAction(): Promise<AuditResult<AuditSnapshot>> {
  try {
    const actor = await admin();
    const data = await db().begin('isolation level repeatable read read only',tx=>readSecretWishAdminAudit(tx,actor.profileId,process.env.ART12_SECRET_WISH_ENABLED==='true'));
    return {ok:true,data};
  } catch(error) { return failure(error); }
}
export async function getSecretWishAdminLetterBodyAction(input:unknown): Promise<AuditResult<string>> {
  try {
    const actor = await admin();
    const data = z.object({recipientId:z.uuid(),slot:z.enum(['own','incoming'])}).strict().parse(input);
    if (!mayReadAuditBody(actor.profileId,data.recipientId,data.slot)) throw new AppError('FORBIDDEN','Твой входящий сюрприз здесь скрыт.');
    // The repository repeats the actor-specific prohibition before its query.
    return {ok:true,data:await db().begin('read only',tx=>readSecretWishAuditBody(tx,actor.profileId,data.recipientId,data.slot))};
  } catch(error) { return failure(error); }
}
