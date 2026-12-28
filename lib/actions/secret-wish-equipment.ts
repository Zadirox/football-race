'use server';
import { z } from 'zod';
import { getViewer } from '@/lib/auth/session';
import { db } from '@/lib/db';
import { hasDatabase } from '@/lib/env';
import { AppError, isAppError } from '@/lib/errors';
import { invalidateSeasonSnapshotCache } from '@/lib/repo/season';
import { changeChristmasEquipment, readOwnChristmasEquipment } from '@/lib/repo/secret-wish-equipment';
import { CHRISTMAS_SLOTS } from '@/lib/secret-wish/identity';
import { COLLECTIONS } from '@/lib/secret-wish/domain';

async function getOwner() {
  if (process.env.ART12_SECRET_WISH_ENABLED!=='true'||!hasDatabase()) throw new AppError('FORBIDDEN');
  const viewer=await getViewer();
  if (!viewer) throw new AppError('AUTH_REQUIRED');
  if (viewer.role==='spectator') throw new AppError('FORBIDDEN');
  return viewer.profileId;
}

export async function getMyChristmasEquipmentAction(){
  try {return await readOwnChristmasEquipment(db(),await getOwner());} catch {return null;}
}

export async function changeMyChristmasEquipmentAction(input:unknown) {
  try {
    const profileId=await getOwner();
    const intent=z.object({slot:z.enum([...CHRISTMAS_SLOTS,'all']),collection:z.enum(COLLECTIONS).nullable()}).strict().parse(input);
    const snapshot=await db().begin(tx=>changeChristmasEquipment(tx,profileId,intent.slot,intent.collection));
    invalidateSeasonSnapshotCache();
    return {ok:true as const,snapshot};
  } catch(error) {
    return {ok:false as const,message:isAppError(error)?error.message:'Не удалось изменить экипировку.'};
  }
}
