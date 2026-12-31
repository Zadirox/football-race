/** Только сервер. Не импортировать из client component. Require real server auth. */
import fs from 'node:fs/promises';
import path from 'node:path';
const allowed = Object.freeze({'poster.webp':'image/webp','mini.mp4':'video/mp4','full.mp4':'video/mp4','full.webm':'video/webm'});
const validKey = key => typeof key==='string' && /^[A-Za-z0-9_-]{24,64}$/.test(key);
const norm = value => String(value??'').normalize('NFC').trim();
const same = (card,binding) => card?.setKind==='club' && card?.id===binding.templateId
 && norm(card.playerName)===binding.playerName && norm(card.clubName)===binding.clubName
 && card.rating===binding.rating && norm(card.rarity)===binding.rarity && norm(card.position)===binding.position;
export function getSecretArtDescriptor(binding,card,proof){
 // proof MUST be derived from authenticated authoritative card-instance/confirmed reveal,
 // not from a request, client payload or a pending sealed letter.
 if(proof?.confirmedEntitlement!==true || proof?.identityRevealed!==true || proof?.specificGrant!==true || !card?.christmasIcon
 || !card?.instanceId || !same(card,binding) || !validKey(binding.assetKey))return null;
 return {schema:1,assetKey:binding.assetKey,effect:'secret'};
}
const rejected = () => new Response(null,{status:404,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
export async function respondSecretMedia({request,key,file,binding,assetRoot,authorize}){
 // authorize must check authenticated current user, an existing matching confirmed
 // card instance or explicit confirmed reveal entitlement. Never accept client claims.
 if(!validKey(key)||key!==binding.assetKey||!Object.hasOwn(allowed,file)||typeof authorize!=='function')return rejected();
 let permitted=false;
 try{permitted=await authorize(binding,request)===true}catch{return rejected()}
 if(!permitted)return rejected();
 if(request.method!=='GET'&&request.method!=='HEAD')return new Response(null,{status:405,headers:{Allow:'GET, HEAD','Cache-Control':'private, no-store'}});
 let data;
 try{data=await fs.readFile(path.join(assetRoot,key,file))}catch{return rejected()}
 const size=data.length, headers=new Headers({'Content-Type':allowed[file],'Accept-Ranges':'bytes','Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Vary':'Cookie, Authorization'});
 const range=request.headers.get('range');
 if(range){
  const m=/^bytes=(\d*)-(\d*)$/.exec(range.trim());
  let start=0,end=size-1;
  if(m&&m[1]){start=Number(m[1]);if(m[2])end=Math.min(Number(m[2]),size-1)}
  else if(m&&m[2]){start=Math.max(0,size-Number(m[2]))}
  if(!m||(!m[1]&&!m[2])||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start){
    headers.set('Content-Range','bytes */'+size);return new Response(null,{status:416,headers});
  }
  headers.set('Content-Range','bytes '+start+'-'+end+'/'+size);headers.set('Content-Length',String(end-start+1));
  return new Response(request.method==='HEAD'?null:data.subarray(start,end+1),{status:206,headers});
 }
 headers.set('Content-Length',String(size));return new Response(request.method==='HEAD'?null:data,{status:200,headers});
}
