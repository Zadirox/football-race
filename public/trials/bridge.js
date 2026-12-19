/** Existing V4.2 IDs/events intentionally unchanged. */
export const TRIAL_IDS=Object.freeze(['grinch','snowman','gift','fan','passenger','magic','chimneySanta','manholeUltra'])
const scene='footballrace:egg-scene-completed', discovery='footballrace:egg-discovered'
const event=(raw)=>{
 const p=raw?.detail??raw
 return p&&TRIAL_IDS.includes(p.eggId)&&typeof p.activationId==='string'&&p.activationId.length>0&&p.activationId.length<=128
  ? {eggId:p.eggId,activationId:p.activationId,skipped:p.skipped===true}:null
}
const states=new Set(['undiscovered','available','active','cooldown','won'])

/**
 * Optional bridge. Pass React callbacks OR attach DOM listeners, not both.
 * This module only coordinates offers; no begin/action/grant methods are exposed.
 */
export function createTrialBridge({api,offer,reportDiscovered=()=>{},onError=()=>{}}){
 if(typeof api?.state!=='function'||typeof offer!=='function')throw new TypeError('Expected api.state and offer callbacks')
 const used=new Map()
 const controller=new AbortController()
 let disposed=false, version=0, detach=null
 const safely=error=>{try{onError(error)}catch{}}
 function once(channel,p){
  const key=channel+':'+p.eggId+':'+p.activationId
  if(disposed||used.has(key))return false
  used.set(key,true)
  if(used.size>256)used.delete(used.keys().next().value)
  return true
 }
 async function onEggDiscovered(raw){
  const p=event(raw)
  if(!p||!once('discover',p))return false
  // Optional hint only. The client event is not evidence to award or unlock prizes.
  try{await reportDiscovered({eggId:p.eggId,activationId:p.activationId,signal:controller.signal});return !disposed}
  catch(error){if(!disposed)safely(error);return false}
 }
 async function onEggSceneCompleted(raw){
  const p=event(raw)
  if(!p||!once('scene',p))return false
  const serial=++version
  try{
   const info=await api.state({eggId:p.eggId,signal:controller.signal})
   if(disposed||version!==serial||!info||info.eggId!==p.eggId||!states.has(info.status)||info.status==='undiscovered')return false
   // React host can queue until reveal is explicitly dismissed; never hide it for the user.
   await offer({eggId:p.eggId,activationId:p.activationId,skipped:p.skipped,state:info})
   return true
  }catch(error){if(!disposed&&serial===version)safely(error);return false}
 }
 function attach(target=globalThis.window){
  if(disposed||!target?.addEventListener)return ()=>{}
  detach?.()
  target.addEventListener(scene,onEggSceneCompleted);target.addEventListener(discovery,onEggDiscovered)
  const release=()=>{target.removeEventListener(scene,onEggSceneCompleted);target.removeEventListener(discovery,onEggDiscovered);if(detach===release)detach=null}
  detach=release;return release
 }
 function dispose(){if(disposed)return;disposed=true;version++;controller.abort();detach?.();used.clear()}
 return {onEggSceneCompleted,onEggDiscovered,attach,dispose}
}
