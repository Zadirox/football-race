/** Copy as app/api/dream-transfers/[assetKey]/[file]/route.ts. */
import 'server-only';
import {getViewer} from '@/lib/auth/session';
import {respondSecretMedia} from '@/lib/server/dream-transfer-secret/secret-art.mjs';
import {confirmedSecretGrant,loadSecretTransferRuntime} from '@/lib/server/dream-transfer-secret/ready-auth';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export async function GET(request:Request,ctx:{params:Promise<{assetKey:string;file:string}>}){
 const {assetKey,file}=await ctx.params;
 const runtime=await loadSecretTransferRuntime();
 if(!runtime)return new Response(null,{status:404,headers:{'Cache-Control':'private, no-store'}});
 const {binding,assetRoot}=runtime;
 return respondSecretMedia({request,key:assetKey,file,binding,
  assetRoot,
  authorize:async()=>{
   const viewer=await getViewer();
   return !!viewer&&viewer.role!=='spectator'&&await confirmedSecretGrant(viewer.profileId,binding);
  }
 });
}
export const HEAD=GET;
